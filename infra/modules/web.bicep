// The Angular site: Azure Static Web Apps on the Free plan (global CDN, free HTTPS certificate).
// We upload the built files ourselves (deployment token), so no source-control link is configured here.

@description('Static Web Apps is available in fewer regions than the rest, e.g. westeurope.')
param location string
param baseName string
param tags object

resource site 'Microsoft.Web/staticSites@2024-04-01' = {
  name: 'stapp-${baseName}'
  location: location
  tags: tags
  sku: {
    name: 'Free'
    tier: 'Free'
  }
  properties: {}
}

output name string = site.name
output url string = 'https://${site.properties.defaultHostname}'
