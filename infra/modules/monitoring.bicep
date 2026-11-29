// Logs and telemetry: a Log Analytics workspace (storage) + Application Insights (APM on top of it).

@description('Azure region.')
param location string

@description('Short name used in resource names, e.g. "tito-dev".')
param baseName string

param tags object

// Stores all logs and traces. The first 5 GB per month are free; the daily cap keeps us far below
// that (0.1 GB/day = about 3 GB/month). When the cap is hit, collection stops until the next day.
resource workspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: 'log-${baseName}'
  location: location
  tags: tags
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30 // 31 days of retention are included free
    workspaceCapping: { dailyQuotaGb: json('0.1') }
  }
}

// Application Insights: requests, dependencies (SQL calls), exceptions, live metrics.
resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: 'appi-${baseName}'
  location: location
  tags: tags
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: workspace.id
  }
}

@description('Given to the API as APPLICATIONINSIGHTS_CONNECTION_STRING.')
output appInsightsConnectionString string = appInsights.properties.ConnectionString
