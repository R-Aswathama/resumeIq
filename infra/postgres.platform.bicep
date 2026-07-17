// Reusable subscription-scoped entry point for ResumeIQ's durable data platform.
// It creates a clearly named data resource group, then deploys PostgreSQL and
// Key Vault into it. The app identity is passed as a principal ID so the app
// can live in a separate resource group without coupling this template to it.
targetScope = 'subscription'

@description('Logical workload name used in tags and deployment names, for example resumeiq.')
param workloadName string = 'resumeiq'

@allowed([
  'development'
  'staging'
  'production'
])
@description('Deployment environment used in tags and the data resource-group name.')
param environmentName string = 'production'

@description('Name of the resource group dedicated to durable database and secret resources.')
param dataResourceGroupName string

@description('Location for the data resource group and subscription deployment record. It does not constrain individual resource locations.')
param dataLocation string = 'eastus2'

@description('Location for Key Vault. Keep East US 2 to reuse the successfully provisioned vault.')
param keyVaultLocation string = 'eastus2'

@description('Location for PostgreSQL Flexible Server. Central US currently offers PostgreSQL 16 and Standard_B1ms to this subscription.')
param postgresLocation string = 'centralus'

@description('Globally unique Key Vault name, for example resumeiq-prod-kv-rs.')
param keyVaultName string

@description('Globally unique PostgreSQL Flexible Server name, for example resumeiq-prod-postgres-rs.')
param postgresServerName string

@description('Name of the ResumeIQ application database.')
param databaseName string = 'resumeiq_app'

@description('Least-privilege PostgreSQL role used by the ResumeIQ application.')
param appDatabaseRole string = 'resumeiq_app'

@description('Principal ID of the existing Container App managed identity that may read the database connection secret.')
param appManagedIdentityPrincipalId string

@description('Object ID of the human deployment operator who may retrieve bootstrap credentials.')
param deployerPrincipalId string

@secure()
@description('PostgreSQL server administrator password. Pass at deployment time; never put it in a parameter file.')
param postgresAdminPassword string

@secure()
@description('Least-privilege application database password. Pass at deployment time; never put it in a parameter file.')
param postgresAppPassword string

var resourceTags = {
  workload: workloadName
  environment: environmentName
  component: 'data-platform'
  managedBy: 'bicep'
}

resource dataResourceGroup 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: dataResourceGroupName
  location: dataLocation
  tags: resourceTags
}

module database './postgres.bicep' = {
  name: '${workloadName}-${environmentName}-data-platform'
  scope: dataResourceGroup
  params: {
    keyVaultLocation: keyVaultLocation
    postgresLocation: postgresLocation
    workloadName: workloadName
    environmentName: environmentName
    appManagedIdentityPrincipalId: appManagedIdentityPrincipalId
    keyVaultName: keyVaultName
    postgresServerName: postgresServerName
    deployerPrincipalId: deployerPrincipalId
    postgresAdminPassword: postgresAdminPassword
    postgresAppPassword: postgresAppPassword
    databaseName: databaseName
    appDatabaseRole: appDatabaseRole
  }
}

output dataResourceGroupName string = dataResourceGroup.name
output databaseSecretKeyVaultUrl string = database.outputs.databaseSecretKeyVaultUrl
output postgresFqdn string = database.outputs.postgresFqdn
output postgresServerResourceId string = database.outputs.postgresServerResourceId
