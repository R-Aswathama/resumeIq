// Provisions an Azure OpenAI resource + model deployment for ResumeIQ,
// and (optionally) grants a principal the role needed for keyless (Entra ID) auth.
//
// Deploy (from the repo root):
//   az group create -n resumeiq-rg -l eastus
//   az deployment group create -g resumeiq-rg -f infra/main.bicep \
//     -p principalId="$(az ad signed-in-user show --query id -o tsv)"

@description('Name of the Azure OpenAI (Cognitive Services) account. Must be globally unique.')
param accountName string = 'resumeiq-openai-${uniqueString(resourceGroup().id)}'

@description('Azure region for the resource.')
param location string = resourceGroup().location

@description('Model deployment name the app uses (AZURE_OPENAI_DEPLOYMENT).')
param deploymentName string = 'gpt-5.4-mini'

@description('Model to deploy.')
param modelName string = 'gpt-5.4-mini'

@description('Model version. Tip: infra/deploy.sh auto-detects the latest GA version.')
param modelVersion string = '2026-03-17'

@description('Deployment SKU: GlobalStandard | Standard | DataZoneStandard | ...')
param skuName string = 'GlobalStandard'

@description('Deployment capacity in thousands of tokens per minute (TPM). Raise this if you hit 429s.')
param capacity int = 50

@description('Principal (object) ID to grant the "Cognitive Services OpenAI User" role for keyless auth. Leave empty to skip.')
param principalId string = ''

resource account 'Microsoft.CognitiveServices/accounts@2024-10-01' = {
  name: accountName
  location: location
  kind: 'OpenAI'
  sku: {
    name: 'S0'
  }
  properties: {
    customSubDomainName: accountName
    publicNetworkAccess: 'Enabled'
    // Keep local (key) auth enabled so either key or keyless works; the app prefers keyless.
    disableLocalAuth: false
  }
}

resource deployment 'Microsoft.CognitiveServices/accounts/deployments@2024-10-01' = {
  parent: account
  name: deploymentName
  sku: {
    name: skuName
    capacity: capacity
  }
  properties: {
    model: {
      format: 'OpenAI'
      name: modelName
      version: modelVersion
    }
  }
}

// Built-in role: "Cognitive Services OpenAI User"
var openAiUserRoleId = '5e0bd9bd-7b93-4f28-af87-19fc36ad61bd'

resource roleAssignment 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (!empty(principalId)) {
  name: guid(account.id, principalId, openAiUserRoleId)
  scope: account
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', openAiUserRoleId)
    principalId: principalId
  }
}

output endpoint string = account.properties.endpoint
output deploymentName string = deploymentName
output accountName string = account.name
