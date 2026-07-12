// Optional monitoring for ResumeIQ: Log Analytics workspace + Application Insights.
// Deploy only when you want telemetry (small ingestion cost):
//   az deployment group create -g resumeiq-rg -f infra/monitoring.bicep \
//     --query properties.outputs.connectionString.value -o tsv
// Put that value into backend/.env as APPLICATIONINSIGHTS_CONNECTION_STRING.

@description('Base name for monitoring resources.')
param name string = 'resumeiq'

@description('Azure region.')
param location string = resourceGroup().location

resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: '${name}-logs'
  location: location
  properties: {
    sku: {
      name: 'PerGB2018'
    }
    retentionInDays: 30
  }
}

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: '${name}-appi'
  location: location
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: workspace.id
  }
}

output connectionString string = appInsights.properties.ConnectionString
output appInsightsName string = appInsights.name
