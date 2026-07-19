// Grant the ResumeIQ Container App identity access to only the hosted identity
// secrets it needs. This module is deployed at the Key Vault's resource-group
// scope because role assignments cannot cross resource groups directly.

@description('Existing Key Vault that stores the ResumeIQ hosted identity secrets.')
param keyVaultName string

@description('Principal ID of the ResumeIQ Container App user-assigned managed identity.')
param appManagedIdentityPrincipalId string

var keyVaultSecretsUserRoleId = '4633458b-17de-408a-b874-0445c86b69e6'

resource keyVault 'Microsoft.KeyVault/vaults@2024-11-01' existing = {
  name: keyVaultName
}

resource authClientSecret 'Microsoft.KeyVault/vaults/secrets@2024-11-01' existing = {
  parent: keyVault
  name: 'auth-client-secret'
}

resource authTransactionEncryptionKey 'Microsoft.KeyVault/vaults/secrets@2024-11-01' existing = {
  parent: keyVault
  name: 'auth-transaction-encryption-key'
}

resource authClientSecretUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(authClientSecret.id, appManagedIdentityPrincipalId, keyVaultSecretsUserRoleId)
  scope: authClientSecret
  properties: {
    principalId: appManagedIdentityPrincipalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', keyVaultSecretsUserRoleId)
  }
}

resource authTransactionEncryptionKeyUser 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(authTransactionEncryptionKey.id, appManagedIdentityPrincipalId, keyVaultSecretsUserRoleId)
  scope: authTransactionEncryptionKey
  properties: {
    principalId: appManagedIdentityPrincipalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', keyVaultSecretsUserRoleId)
  }
}
