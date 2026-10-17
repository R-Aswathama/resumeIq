// ResumeIQ app hosting: Azure Container Apps running the combined image
// (FastAPI + built SPA), with a user-assigned identity that pulls from ACR and
// calls the EXISTING Azure OpenAI account keyless. Production may receive its
// database URL from a Key Vault-backed Container Apps secret.
//
// Deployed at resource-group scope by infra/deploy-app.sh (same RG as the OpenAI
// resource, e.g. resumeiq-rg). The OpenAI account is referenced, never recreated.

@description('Azure region for the app resources.')
param location string = resourceGroup().location

@description('Short name prefix for created resources.')
param namePrefix string = 'resumeiq'

@description('Name of the EXISTING Azure Container Registry to pull the image from.')
param acrName string

@description('Image (repository:tag) already pushed to the ACR, e.g. resumeiq:latest.')
param imageName string

@description('Deploy the internal fixed-template resume renderer.')
param resumeRendererEnabled bool = false

@description('Renderer image (repository:immutable-tag) already pushed to the ACR.')
param resumeRendererImageName string = 'resumeiq-renderer:disabled'

@description('Expose the signed-in resume editor after the renderer and UI pass staged verification.')
param resumeEditorEnabled bool = false

@description('Expose flexible resume controls after their staged test rollout.')
param flexibleResumeBuilderEnabled bool = false

@description('Expose the ATS-safe template gallery after its staged test rollout.')
param resumeTemplateGalleryEnabled bool = false

@description('Expose bounded resume style controls after renderer compatibility is deployed.')
param resumeStylePanelEnabled bool = false

@description('Expose the AI cover letter generator after the resume editor is generally available.')
param coverLetterEnabled bool = false

@description('Name of the EXISTING Azure OpenAI account to grant access to.')
param openAiAccountName string

@description('Azure OpenAI deployment (model) name, e.g. gpt-5.4-mini.')
param openAiDeploymentName string

@secure()
@description('Key Vault secret URL containing the PostgreSQL database connection string. Empty keeps local SQLite.')
param databaseSecretKeyVaultUrl string = ''

@allowed([
  'disabled'
  'observe'
  'required'
])
@description('Authentication rollout mode. Keep disabled until Entra External ID is configured and verified.')
param authEnforcementMode string = 'disabled'

@description('Entra External ID authority, for example https://tenant.ciamlogin.com/tenant.onmicrosoft.com.')
param authAuthority string = ''

@description('Exact issuer expected in hosted identity tokens.')
param authExpectedIssuer string = ''

@description('Public client ID for the ResumeIQ hosted identity application.')
param authClientId string = ''

@description('Exact hosted identity callback URI, for example https://tryresumeiq.com/api/auth/callback.')
param authRedirectUri string = ''

@description('Resource group containing the Key Vault auth secrets.')
param authKeyVaultResourceGroup string = ''

@description('Key Vault name containing the auth client secret and flow encryption key.')
param authKeyVaultName string = ''

@secure()
@description('Versionless Key Vault URL for the Entra confidential-client secret.')
param authClientSecretKeyVaultUrl string = ''

@secure()
@description('Versionless Key Vault URL for the Fernet key used to encrypt transient OIDC code-flow state.')
param authTransactionEncryptionKeyKeyVaultUrl string = ''

var suffix = take(uniqueString(resourceGroup().id, namePrefix), 6)
var tags = { app: 'resumeiq' }
var rendererName = '${namePrefix}-renderer-${suffix}'
var rendererIdentityName = '${namePrefix}-renderer-id-${suffix}'
var rendererIdentityId = resourceId('Microsoft.ManagedIdentity/userAssignedIdentities', rendererIdentityName)
var effectiveResumeEditorEnabled = resumeRendererEnabled && resumeEditorEnabled

// Built-in role definition IDs (public Azure constants).
var acrPullRoleId = '7f951dda-4ed3-4680-a7ca-43fe172d538d'
var openAiUserRoleId = '5e0bd9bd-7b93-4f28-af87-19fc36ad61bd'
var authSecretsConfigured = !empty(authClientSecretKeyVaultUrl) && !empty(authTransactionEncryptionKeyKeyVaultUrl)
var authKeyVaultConfigured = authSecretsConfigured && !empty(authKeyVaultResourceGroup) && !empty(authKeyVaultName)
var databaseSecrets = empty(databaseSecretKeyVaultUrl) ? [] : [
  {
    name: 'database-url'
    keyVaultUrl: databaseSecretKeyVaultUrl
    identity: identity.id
  }
]
var databaseEnvironment = empty(databaseSecretKeyVaultUrl) ? [
  { name: 'DATABASE_URL', value: 'sqlite:////app/resumeiq.db' }
] : [
  { name: 'DATABASE_URL', secretRef: 'database-url' }
]
var authSecrets = authKeyVaultConfigured ? [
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
var authSecretEnvironment = authKeyVaultConfigured ? [
  { name: 'AUTH_CLIENT_SECRET', secretRef: 'auth-client-secret' }
  { name: 'AUTH_TRANSACTION_ENCRYPTION_KEY', secretRef: 'auth-transaction-encryption-key' }
] : []

resource acr 'Microsoft.ContainerRegistry/registries@2023-07-01' existing = {
  name: acrName
}

resource openAi 'Microsoft.CognitiveServices/accounts@2023-05-01' existing = {
  name: openAiAccountName
}

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: '${namePrefix}-id-${suffix}'
  location: location
  tags: tags
}

resource rendererIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = if (resumeRendererEnabled) {
  name: rendererIdentityName
  location: location
  tags: union(tags, { component: 'resume-renderer' })
}

// Let the identity pull the image from ACR.
resource acrPull 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(acr.id, identity.id, acrPullRoleId)
  scope: acr
  properties: {
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', acrPullRoleId)
  }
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

// Let the identity call Azure OpenAI keyless (Cognitive Services OpenAI User).
resource openAiUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(openAi.id, identity.id, openAiUserRoleId)
  scope: openAi
  properties: {
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', openAiUserRoleId)
  }
}

// This module runs in the Key Vault resource group, allowing secret-level RBAC
// without expanding access to the entire vault.
module authKeyVaultAccess './auth-keyvault-access.bicep' = if (authKeyVaultConfigured) {
  name: 'authKeyVaultAccess'
  scope: resourceGroup(authKeyVaultResourceGroup)
  params: {
    keyVaultName: authKeyVaultName
    appManagedIdentityPrincipalId: identity.properties.principalId
  }
}

resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: '${namePrefix}-logs-${suffix}'
  location: location
  tags: tags
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
  }
}

resource managedEnv 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: '${namePrefix}-env-${suffix}'
  location: location
  tags: tags
  properties: {
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: logs.properties.customerId
        sharedKey: logs.listKeys().primarySharedKey
      }
    }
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
            { name: 'RENDER_TIMEOUT_SECONDS', value: '35' }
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
  name: '${namePrefix}-app-${suffix}'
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
      secrets: concat(databaseSecrets, authSecrets)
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
            { name: 'COVER_LETTER_ENABLED', value: string(effectiveResumeEditorEnabled && coverLetterEnabled) }
            { name: 'RESUME_RENDERER_URL', value: resumeRendererEnabled ? 'https://${rendererName}.internal.${managedEnv.properties.defaultDomain}' : '' }
            { name: 'RESUME_RENDERER_TIMEOUT_SECONDS', value: '45' }
            ...databaseEnvironment
            ...authEnvironment
            ...authSecretEnvironment
            // Tells DefaultAzureCredential which user-assigned identity to use.
            { name: 'AZURE_CLIENT_ID', value: identity.properties.clientId }
          ]
        }
      ]
      // Keep one replica while API rate limiting is intentionally in-memory.
      // PostgreSQL is durable across revisions; revisit this limit when the
      // rate limiter moves to shared infrastructure.
      scale: {
        minReplicas: 1
        maxReplicas: 1
      }
    }
  }
  dependsOn: [
    acrPull
    openAiUser
  ]
}

output appUrl string = 'https://${app.properties.configuration.ingress.fqdn}'
output appName string = app.name
output rendererName string = resumeRendererEnabled ? rendererName : ''
