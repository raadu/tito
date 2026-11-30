// Settings for the "dev" environment. The SQL admin group's object ID (and optionally your IP)
// is passed on the command line / by the pipeline, so it never ends up in git.
using 'main.bicep'

param environmentName = 'dev'
param location = 'swedencentral'
param staticWebAppLocation = 'eastus2' // West Europe isn't accepting new Static Web Apps customers; content is served from a global CDN anyway
param sqlAdminObjectId = ''
