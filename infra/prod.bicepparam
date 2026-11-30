// Settings for the "prod" environment: same template, separate resources (rg-tito-prod, ...).
using 'main.bicep'

param environmentName = 'prod'
param location = 'swedencentral'
param staticWebAppLocation = 'eastus2'
param sqlAdminObjectId = ''
