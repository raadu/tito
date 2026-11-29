// Settings for the "dev" environment. Personal values (SQL admin, your IP) are passed on the
// command line instead, so they never end up in git.
using 'main.bicep'

param environmentName = 'dev'
param location = 'swedencentral'
param staticWebAppLocation = 'eastus2' // West Europe isn't accepting new Static Web Apps customers; content is served from a global CDN anyway
param sqlAdminLogin = ''
param sqlAdminObjectId = ''
