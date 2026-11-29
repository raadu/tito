// The API: an App Service plan (the server capacity) on the free F1 tier + a Linux Web App running .NET 10.

param location string
param baseName string
param uniqueSuffix string
param tags object

@description('SQL server host name, e.g. sql-tito-dev-abc12.database.windows.net.')
param sqlServerFqdn string
param sqlDatabaseName string
param appInsightsConnectionString string

@description('The Angular site, e.g. https://xyz.azurestaticapps.net. The only browser origin allowed to call the API.')
param allowedOrigin string

// F1 = Free: shared CPU, 60 CPU-minutes per day, 1 GB RAM, no "Always On" (the app sleeps when idle).
resource plan 'Microsoft.Web/serverfarms@2024-04-01' = {
  name: 'asp-${baseName}'
  location: location
  tags: tags
  kind: 'linux'
  sku: {
    name: 'F1'
    tier: 'Free'
  }
  properties: {
    reserved: true // required for Linux plans
  }
}

resource app 'Microsoft.Web/sites@2024-04-01' = {
  // Part of a public address (<name>.azurewebsites.net), so it must be globally unique.
  name: 'app-${baseName}-api-${uniqueSuffix}'
  location: location
  tags: tags
  kind: 'app,linux'
  identity: {
    type: 'SystemAssigned' // the app gets its own Entra identity: used to log in to SQL, no password
  }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'DOTNETCORE|10.0'
      appCommandLine: 'dotnet Tito.Api.dll' // which file to start (we deploy a pre-built zip)
      alwaysOn: false // not available on F1
      ftpsState: 'Disabled'
      minTlsVersion: '1.2'
      http20Enabled: true
      appSettings: [
        // Read by ConnectionStrings:tito. "Active Directory Default" = log in with the Managed Identity.
        {
          name: 'ConnectionStrings__tito'
          value: 'Server=tcp:${sqlServerFqdn},1433;Database=${sqlDatabaseName};Authentication=Active Directory Default;Encrypt=True;TrustServerCertificate=False;'
        }
        { name: 'Cors__AllowedOrigins__0', value: allowedOrigin }
        // App Service sits behind Azure's proxies: trust X-Forwarded-For so the API sees the real
        // client IP (the per-IP rate limit depends on it) and the original https scheme.
        { name: 'ASPNETCORE_FORWARDEDHEADERS_ENABLED', value: 'true' }
        { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsightsConnectionString }
      ]
    }
  }
}

output webAppName string = app.name
output apiUrl string = 'https://${app.properties.defaultHostName}'
@description('Object ID of the app\'s Managed Identity, granted database access after deployment.')
output principalId string = app.identity.principalId
