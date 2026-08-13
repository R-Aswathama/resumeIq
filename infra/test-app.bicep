// Named test Container App that deliberately reuses the production backend
// services selected by the operator: environment, identity, ACR, Azure OpenAI,
// Key Vault, logging, and database. It never creates a second environment,
// workspace, identity, registry, model deployment, or custom-domain binding.

@description('Azure region for the existing shared services.')
param location string = resourceGroup().location

@description('Clear, stable name for the dedicated test Container App.')
param containerAppName string = 'resumeiq-test-app'

@description('Existing Container Apps environment shared with the production app.')
param managedEnvironmentName string

@description('Existing production user-assigned identity shared with the production app.')
param managedIdentityName string

@description('Existing Azure Container Registry name.')
param acrName string

@description('Image repository and tag already pushed to the shared registry.')
param imageName string

@description('Deploy the isolated renderer used only by this test app.')
param resumeRendererEnabled bool = false

@description('Renderer image repository and immutable tag already pushed to the shared registry.')
param resumeRendererImageName string = 'resumeiq-renderer:disabled'

@description('Expose the editor in the test app after its renderer is healthy.')
param resumeEditorEnabled bool = false

@description('Expose flexible resume controls in the isolated test app.')
param flexibleResumeBuilderEnabled bool = false

@description('Expose the ATS-safe template gallery in the isolated test app.')
param resumeTemplateGalleryEnabled bool = false

@description('Expose bounded resume style controls in the isolated test app.')
param resumeStylePanelEnabled bool = false

@description('Existing Azure OpenAI account name.')
param openAiAccountName string

@description('Existing Azure OpenAI deployment name.')
param openAiDeploymentName string

@secure()
@description('Existing Key Vault URL for the shared production PostgreSQL connection string.')
param databaseSecretKeyVaultUrl string

@allowed([
  'disabled'
  'observe'
  'required'
])
param authEnforcementMode string = 'disabled'

param authAuthority string = ''
param authExpectedIssuer string = ''
param authClientId string = ''
param authRedirectUri string = ''

@secure()
param authClientSecretKeyVaultUrl string = ''

@secure()
param authTransactionEncryptionKeyKeyVaultUrl string = ''

var tags = {
  app: 'resumeiq'
  environment: 'test'
  managedBy: 'bicep'
}
var acrPullRoleId = '7f951dda-4ed3-4680-a7ca-43fe172d538d'
var rendererName = '${containerAppName}-renderer'
var rendererIdentityName = '${containerAppName}-renderer-id'
var rendererIdentityId = resourceId('Microsoft.ManagedIdentity/userAssignedIdentities', rendererIdentityName)
var effectiveResumeEditorEnabled = resumeRendererEnabled && resumeEditorEnabled
var authSecretsConfigured = !empty(authClientSecretKeyVaultUrl) && !empty(authTransactionEncryptionKeyKeyVaultUrl)
var authSecrets = authSecretsConfigured ? [
  {
    name: 'auth-client-secret'
    keyVaultUrl: authClientSecretKeyVaultUrl
    identity: identity.id
  }
  {
    name: 'auth-transaction-encryption-key'
    keyVaultUrl: authTransactionEncryptionKeyKeyVaultUrl
    identity: identity.id
  }
] : []
var authEnvironment = [
  { name: 'AUTH_ENFORCEMENT_MODE', value: authEnforcementMode }
  { name: 'AUTH_AUTHORITY', value: authAuthority }
  { name: 'AUTH_EXPECTED_ISSUER', value: authExpectedIssuer }
  { name: 'AUTH_CLIENT_ID', value: authClientId }
  { name: 'AUTH_REDIRECT_URI', value: authRedirectUri }
]
var authSecretEnvironment = authSecretsConfigured ? [
  { name: 'AUTH_CLIENT_SECRET', secretRef: 'auth-client-secret' }
  { name: 'AUTH_TRANSACTION_ENCRYPTION_KEY', secretRef: 'auth-transaction-encryption-key' }
] : []

resource managedEnv 'Microsoft.App/managedEnvironments@2024-03-01' existing = {
  name: managedEnvironmentName
}

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
  name: managedIdentityName
}

resource rendererIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = if (resumeRendererEnabled) {
  name: rendererIdentityName
  location: location
  tags: union(tags, { component: 'resume-renderer' })
}

resource acr 'Microsoft.ContainerRegistry/registries@2023-07-01' existing = {
  name: acrName
}

resource openAi 'Microsoft.CognitiveServices/accounts@2023-05-01' existing = {
  name: openAiAccountName
}

resource rendererAcrPull 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (resumeRendererEnabled) {
  name: guid(acr.id, rendererIdentityId, acrPullRoleId)
  scope: acr
  properties: {
    principalId: rendererIdentity!.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', acrPullRoleId)
  }
}

resource renderer 'Microsoft.App/containerApps@2024-03-01' = if (resumeRendererEnabled) {
  name: rendererName
  location: location
  tags: union(tags, { component: 'resume-renderer' })
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${rendererIdentityId}': {}
    }
  }
  properties: {
    managedEnvironmentId: managedEnv.id
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: false
        targetPort: 8080
        transport: 'auto'
        allowInsecure: false
      }
      registries: [
        {
          server: acr.properties.loginServer
          identity: rendererIdentityId
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'resume-renderer'
          image: '${acr.properties.loginServer}/${resumeRendererImageName}'
          resources: {
            cpu: json('0.5')
            memory: '1Gi'
          }
          probes: [
            {
              type: 'Startup'
              httpGet: {
                path: '/health'
                port: 8080
                scheme: 'HTTP'
              }
              initialDelaySeconds: 2
              periodSeconds: 2
              timeoutSeconds: 2
              failureThreshold: 30
            }
            {
              type: 'Liveness'
              httpGet: {
                path: '/health'
                port: 8080
                scheme: 'HTTP'
              }
              initialDelaySeconds: 5
              periodSeconds: 30
              timeoutSeconds: 3
              failureThreshold: 3
            }
            {
              type: 'Readiness'
              httpGet: {
                path: '/health'
                port: 8080
                scheme: 'HTTP'
              }
              periodSeconds: 10
              timeoutSeconds: 3
              failureThreshold: 3
            }
          ]
          env: [
            { name: 'RENDER_TIMEOUT_SECONDS', value: '20' }
          ]
        }
      ]
      scale: {
        minReplicas: 1
        maxReplicas: 2
        rules: [
          {
            name: 'one-render-per-replica'
            http: {
              metadata: {
                concurrentRequests: '1'
              }
            }
          }
        ]
      }
    }
  }
  dependsOn: [
    rendererAcrPull
  ]
}

resource app 'Microsoft.App/containerApps@2024-03-01' = {
  name: containerAppName
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${identity.id}': {}
    }
  }
  properties: {
    managedEnvironmentId: managedEnv.id
    configuration: {
      secrets: concat([
        {
          name: 'database-url'
          keyVaultUrl: databaseSecretKeyVaultUrl
          identity: identity.id
        }
      ], authSecrets)
      ingress: {
        external: true
        targetPort: 8000
        transport: 'auto'
      }
      registries: [
        {
          server: acr.properties.loginServer
          identity: identity.id
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'resumeiq'
          image: '${acr.properties.loginServer}/${imageName}'
          resources: {
            cpu: json('0.5')
            memory: '1Gi'
          }
          env: [
            { name: 'ENVIRONMENT', value: 'production' }
            { name: 'LLM_PROVIDER', value: 'auto' }
            { name: 'AZURE_OPENAI_ENDPOINT', value: openAi.properties.endpoint }
            { name: 'AZURE_OPENAI_DEPLOYMENT', value: openAiDeploymentName }
            { name: 'RESUME_EDITOR_ENABLED', value: string(effectiveResumeEditorEnabled) }
            { name: 'FLEXIBLE_RESUME_BUILDER_ENABLED', value: string(effectiveResumeEditorEnabled && flexibleResumeBuilderEnabled) }
            { name: 'RESUME_TEMPLATE_GALLERY_ENABLED', value: string(effectiveResumeEditorEnabled && flexibleResumeBuilderEnabled && resumeTemplateGalleryEnabled) }
            { name: 'RESUME_STYLE_PANEL_ENABLED', value: string(effectiveResumeEditorEnabled && flexibleResumeBuilderEnabled && resumeTemplateGalleryEnabled && resumeStylePanelEnabled) }
            { name: 'RESUME_RENDERER_URL', value: resumeRendererEnabled ? 'https://${rendererName}.internal.${managedEnv.properties.defaultDomain}' : '' }
            { name: 'RESUME_RENDERER_TIMEOUT_SECONDS', value: '25' }
            { name: 'DATABASE_URL', secretRef: 'database-url' }
            ...authEnvironment
            ...authSecretEnvironment
            { name: 'AZURE_CLIENT_ID', value: identity.properties.clientId }
          ]
        }
      ]
      scale: {
        minReplicas: 1
        maxReplicas: 1
      }
    }
  }
}

output appName string = app.name
output appUrl string = 'https://${app.properties.configuration.ingress.fqdn}'
output rendererName string = resumeRendererEnabled ? rendererName : ''
