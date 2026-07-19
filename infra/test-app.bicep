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

resource acr 'Microsoft.ContainerRegistry/registries@2023-07-01' existing = {
  name: acrName
}

resource openAi 'Microsoft.CognitiveServices/accounts@2023-05-01' existing = {
  name: openAiAccountName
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
