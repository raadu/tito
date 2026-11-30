// Azure SQL: a logical server that only accepts Microsoft Entra logins, and one database on the free offer.

param location string
param baseName string
param uniqueSuffix string
param tags object

@description('Entra user or group that administers the server (its display name, e.g. a UPN or group name).')
param adminLogin string

@description('Object ID of that user or group.')
param adminObjectId string

@description('Group = everyone in the group is admin (you + the pipeline). User = one person.')
@allowed(['User', 'Group'])
param adminPrincipalType string = 'Group'

@description('Optional: your current public IP, so you can run migrations from your own machine. Empty = no rule.')
param clientIp string = ''

// Server names are part of a public DNS name (<name>.database.windows.net), so they must be globally unique.
resource server 'Microsoft.Sql/servers@2023-08-01' = {
  name: 'sql-${baseName}-${uniqueSuffix}'
  location: location
  tags: tags
  properties: {
    minimalTlsVersion: '1.2'
    publicNetworkAccess: 'Enabled' // the free App Service tier can't use private networking
    administrators: {
      administratorType: 'ActiveDirectory'
      principalType: adminPrincipalType
      login: adminLogin
      sid: adminObjectId
      tenantId: tenant().tenantId
      azureADOnlyAuthentication: true // no SQL usernames/passwords at all
    }
  }
}

// 0.0.0.0 - 0.0.0.0 is Azure's special rule meaning "allow connections from Azure services"
// (our App Service). It does NOT open the server to the internet.
resource allowAzure 'Microsoft.Sql/servers/firewallRules@2023-08-01' = {
  parent: server
  name: 'AllowAzureServices'
  properties: {
    startIpAddress: '0.0.0.0'
    endIpAddress: '0.0.0.0'
  }
}

// `if (...)` = conditional resource: only created when a client IP was passed.
resource allowClient 'Microsoft.Sql/servers/firewallRules@2023-08-01' = if (!empty(clientIp)) {
  parent: server
  name: 'AllowDeveloperMachine'
  properties: {
    startIpAddress: clientIp
    endIpAddress: clientIp
  }
}

// The free offer: serverless General Purpose with a monthly free amount
// (100,000 vCore-seconds + 32 GB). AutoPause = when that's used up, the database pauses until
// next month instead of billing.
resource database 'Microsoft.Sql/servers/databases@2023-08-01' = {
  parent: server
  name: 'tito'
  location: location
  tags: tags
  sku: {
    name: 'GP_S_Gen5_2'
    tier: 'GeneralPurpose'
    family: 'Gen5'
    capacity: 2
  }
  properties: {
    useFreeLimit: true
    freeLimitExhaustionBehavior: 'AutoPause'
    autoPauseDelay: 60 // minutes idle before pausing (saves free vCore-seconds)
    minCapacity: json('0.5')
    maxSizeBytes: 34359738368 // 32 GB, the free offer's limit
    zoneRedundant: false
    requestedBackupStorageRedundancy: 'Local'
  }
}

output serverName string = server.name
output serverFqdn string = server.properties.fullyQualifiedDomainName
output databaseName string = database.name
