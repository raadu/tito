# Deploying TITO to Azure (manual)
Everything runs on free tiers. The pipeline in `pipelines/` runs these steps automatically; this is the manual version, run from the repository root.

# Requirements
* [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli), signed in with `az login`
* .NET 10 SDK and Node.js 24 (same as running locally)

# 1. Create or update the Azure resources
The SQL admin is the Entra group `tito-sql-admins` (you + the pipeline's identity). Use `prod.bicepparam` for prod.
```
GROUP_ID=$(az ad group show --group tito-sql-admins --query id -o tsv)
IP=$(curl -s https://api.ipify.org)

az deployment sub what-if --name tito-dev --location swedencentral --template-file infra/main.bicep \
  --parameters infra/dev.bicepparam sqlAdminObjectId="$GROUP_ID" clientIp="$IP"

az deployment sub create --name tito-dev --location swedencentral --template-file infra/main.bicep \
  --parameters infra/dev.bicepparam sqlAdminObjectId="$GROUP_ID" clientIp="$IP"
```
* `what-if` only shows what would change. `create` makes the changes and prints the names and URLs used below.
* The group ID and your IP are passed here, not stored in git. Your IP lets you run steps 2 and 3.

# 2. Update the database
```
dotnet ef migrations bundle --project src/Tito.Infrastructure --self-contained -r osx-arm64 -o artifacts/efbundle --force
./artifacts/efbundle --connection "Server=tcp:<sqlServerFqdn>,1433;Database=tito;Authentication=Active Directory Default;Encrypt=True;Connect Timeout=120;"
```

First deployment of each environment only (the pipeline can't do this one): give the API's Managed Identity read/write access.
```
dotnet run infra/scripts/grant-db-access.cs -- <sqlServerFqdn> tito <webAppName>
```

# 3. Deploy the API
```
dotnet publish src/Tito.Api -c Release -o artifacts/api
(cd artifacts/api && zip -qr ../api.zip .)
az webapp deploy -g rg-tito-dev -n <webAppName> --src-path artifacts/api.zip --type zip
curl https://<webAppName>.azurewebsites.net/health
```

# 4. Deploy the Angular app
```
cd web/tito-web
npx ng build
echo '{ "apiBaseUrl": "https://<webAppName>.azurewebsites.net" }' > dist/tito-web/browser/config.json
TOKEN=$(az staticwebapp secrets list --name stapp-tito-dev -g rg-tito-dev --query properties.apiKey -o tsv)
npx @azure/static-web-apps-cli deploy dist/tito-web/browser --deployment-token "$TOKEN" --env production
```

# Current dev environment
* Site: https://gray-wave-00fb07b0f.4.azurestaticapps.net
* API: https://app-tito-dev-api-mt6vf.azurewebsites.net
* Resource group: `rg-tito-dev` (Sweden Central; the Static Web App is in East US 2)
