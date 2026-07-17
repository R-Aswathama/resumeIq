// Durable PostgreSQL foundation for ResumeIQ. The application receives only the
// limited app-role connection string through Key Vault; the server administrator
// credential is retained for idempotent infrastructure bootstrap only.

@description('Region for the Key Vault. Keep this stable when reusing an existing vault.')
param keyVaultLocation string = 'eastus2'

@description('Region for PostgreSQL Flexible Server. Central US is available to the current subscription.')
param postgresLocation string = 'centralus'

@description('Logical workload name used for tags, for example resumeiq.')
param workloadName string = 'resumeiq'

@allowed([
  'development'
  'staging'
  'production'
])
@description('Deployment environment used for resource tags.')
param environmentName string = 'production'

@description('Principal ID of the Container App managed identity that may read the database connection secret.')
param appManagedIdentityPrincipalId string

@description('Globally unique Key Vault name.')
param keyVaultName string

@description('Globally unique PostgreSQL Flexible Server name.')
param postgresServerName string

@description('Object ID of the human deployment operator who may retrieve bootstrap credentials.')
param deployerPrincipalId string

@secure()
@description('PostgreSQL server administrator password. Never output or log this value.')
param postgresAdminPassword string

@secure()
@description('Limited ResumeIQ application-role password. Generated URL-safe by the deployment script.')
param postgresAppPassword string

param databaseName string = 'resumeiq'
param appDatabaseRole string = 'resumeiq_app'

var tags = {
  workload: workloadName
  environment: environmentName
  component: 'data-platform'
  managedBy: 'bicep'
}
var databaseUrl = 'postgresql+psycopg2://${appDatabaseRole}:${postgresAppPassword}@${postgresServerName}.postgres.database.azure.com:5432/${databaseName}?sslmode=require'

module keyVault 'br/public:avm/res/key-vault/vault:0.13.3' = {
  name: 'keyVaultDeployment'
  params: {
    name: keyVaultName
    location: keyVaultLocation
    sku: 'standard'
    enableRbacAuthorization: true
    enableSoftDelete: true
    enablePurgeProtection: true
    softDeleteRetentionInDays: 7
    publicNetworkAccess: 'Enabled'
    enableTelemetry: false
    tags: tags
    roleAssignments: [
      {
        principalId: deployerPrincipalId
        principalType: 'User'
        roleDefinitionIdOrName: 'Key Vault Secrets Officer'
      }
    ]
    secrets: [
      {
        name: 'database-url'
        value: databaseUrl
        contentType: 'application/x-postgresql-connection-string'
        roleAssignments: [
          {
            principalId: appManagedIdentityPrincipalId
            principalType: 'ServicePrincipal'
            roleDefinitionIdOrName: 'Key Vault Secrets User'
          }
        ]
      }
      {
        name: 'postgres-admin-password'
        value: postgresAdminPassword
        contentType: 'text/plain'
      }
      {
        name: 'postgres-app-password'
        value: postgresAppPassword
        contentType: 'text/plain'
      }
    ]
  }
}

module postgres 'br/public:avm/res/db-for-postgre-sql/flexible-server:0.15.4' = {
  name: 'postgresDeployment'
  params: {
    name: postgresServerName
    location: postgresLocation
    availabilityZone: -1
    skuName: 'Standard_B1ms'
    tier: 'Burstable'
    version: '16'
    administratorLogin: 'resumeiqadmin'
    administratorLoginPassword: postgresAdminPassword
    authConfig: {
      activeDirectoryAuth: 'Disabled'
      passwordAuth: 'Enabled'
    }
    autoGrow: 'Disabled'
    backupRetentionDays: 7
    databases: [
      {
        name: databaseName
        charset: 'UTF8'
        collation: 'en_US.utf8'
      }
    ]
    firewallRules: [
      {
        name: 'AllowAzureServices'
        startIpAddress: '0.0.0.0'
        endIpAddress: '0.0.0.0'
      }
    ]
    geoRedundantBackup: 'Disabled'
    highAvailability: 'Disabled'
    publicNetworkAccess: 'Enabled'
    serverThreatProtection: 'Disabled'
    storageSizeGB: 32
    storageType: 'Premium_LRS'
    enableTelemetry: false
    tags: tags
  }
}

output databaseSecretKeyVaultUrl string = '${keyVault.outputs.?uri ?? ''}secrets/database-url'
output postgresFqdn string = postgres.outputs.?fqdn ?? ''
output postgresServerResourceId string = postgres.outputs.?resourceId ?? ''
