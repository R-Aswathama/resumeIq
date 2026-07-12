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

@description('Name of the EXISTING Azure OpenAI account to grant access to.')
param openAiAccountName string

@description('Azure OpenAI deployment (model) name, e.g. gpt-5.4-mini.')
param openAiDeploymentName string

@secure()
@description('Key Vault secret URL containing the PostgreSQL database connection string. Empty keeps local SQLite.')
param databaseSecretKeyVaultUrl string = ''

var suffix = take(uniqueString(resourceGroup().id, namePrefix), 6)
var tags = { app: 'resumeiq' }

// Built-in role definition IDs (public Azure constants).
var acrPullRoleId = '7f951dda-4ed3-4680-a7ca-43fe172d538d'
var openAiUserRoleId = '5e0bd9bd-7b93-4f28-af87-19fc36ad61bd'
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
      secrets: databaseSecrets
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
            ...databaseEnvironment
            // Tells DefaultAzureCredential which user-assigned identity to use.
            { name: 'AZURE_CLIENT_ID', value: identity.properties.clientId }
          ]
        }
      ]
      // Single always-on replica: local SQLite persists while the app runs.
      // (SQLite can't run on Azure Files — SMB lacks the file locks it needs; use
      // Postgres if you need reports to survive redeploys / horizontal scaling.)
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
