// TITO infrastructure for one environment (e.g. "dev"). Everything uses a free tier.
//
//   az deployment sub create --location swedencentral --template-file infra/main.bicep \
//     --parameters infra/dev.bicepparam sqlAdminObjectId=<group object id>
//
// Deployed at subscription scope so the resource group is created here too.
targetScope = 'subscription'

@description('Environment name, part of every resource name: dev, prod, ...')
param environmentName string

@description('Region for the API, database and monitoring.')
param location string = 'swedencentral'

@description('Static Web Apps supports fewer regions, so it gets its own.')
param staticWebAppLocation string = 'eastus2'

@description('SQL administrator: an Entra group (or user) display name.')
param sqlAdminLogin string = 'tito-sql-admins'

@description('SQL administrator: that group\'s (or user\'s) Entra object ID. Passed on the command line, not stored in git.')
param sqlAdminObjectId string

@description('Group (default: you + the pipeline) or User.')
@allowed(['User', 'Group'])
param sqlAdminType string = 'Group'

@description('Optional: your public IP, allowed through the SQL firewall so you can run migrations.')
param clientIp string = ''

var baseName = 'tito-${environmentName}'
// Same inputs -> same 5 characters every time, so redeploying reuses the same names.
var uniqueSuffix = take(uniqueString(subscription().id, environmentName), 5)
var tags = {
  app: 'tito'
  environment: environmentName
}

resource rg 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: 'rg-${baseName}'
  location: location
  tags: tags
}

module monitoring 'modules/monitoring.bicep' = {
  scope: rg
  params: {
    location: location
    baseName: baseName
    tags: tags
  }
}

module sql 'modules/sql.bicep' = {
  scope: rg
  params: {
    location: location
    baseName: baseName
    uniqueSuffix: uniqueSuffix
    tags: tags
    adminLogin: sqlAdminLogin
    adminObjectId: sqlAdminObjectId
    adminPrincipalType: sqlAdminType
    clientIp: clientIp
  }
}

module web 'modules/web.bicep' = {
  scope: rg
  params: {
    location: staticWebAppLocation
    baseName: baseName
    tags: tags
  }
}

// The API needs outputs from the other modules, so Bicep deploys it after them automatically.
module api 'modules/api.bicep' = {
  scope: rg
  params: {
    location: location
    baseName: baseName
    uniqueSuffix: uniqueSuffix
    tags: tags
    sqlServerFqdn: sql.outputs.serverFqdn
    sqlDatabaseName: sql.outputs.databaseName
    appInsightsConnectionString: monitoring.outputs.appInsightsConnectionString
    allowedOrigin: web.outputs.url
  }
}

// Printed after deployment; the deploy steps use them.
output resourceGroup string = rg.name
output apiUrl string = api.outputs.apiUrl
output webAppName string = api.outputs.webAppName
output apiPrincipalName string = api.outputs.webAppName // the database user is named after the app
output siteUrl string = web.outputs.url
output staticWebAppName string = web.outputs.name
output sqlServerFqdn string = sql.outputs.serverFqdn
output sqlDatabaseName string = sql.outputs.databaseName
