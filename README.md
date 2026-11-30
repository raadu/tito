# Introduction
TITO - Employee Time In / Time Out.<br/>
Employees time in and out from a shared link, a live board shows who is working today, and a stats page shows attendance, arrival times and leaderboards.

Created using .NET 10 (ASP.NET Core Web API, Entity Framework Core, SQL Server), Angular and .NET Aspire. <br/>
Check [.NET Documentation](https://learn.microsoft.com/dotnet/), [Angular Documentation](https://angular.dev) and [Aspire Documentation](https://aspire.dev) for help.

# Requirements
* [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0)
* [Node.js 24](https://nodejs.org) (with nvm: `nvm use`)
* [Docker Desktop](https://www.docker.com/products/docker-desktop) (running), for the SQL Server database

# Installation
At first clone the github repository to your local machine.
```
git clone https://github.com/raadu/tito
```

To run the app go to project directory and enter these commands serially
```
dotnet tool restore
dotnet run --project src/Tito.AppHost
```

* This starts everything together: SQL Server in Docker, the API and the Angular app. The first run takes a few minutes (it downloads SQL Server and installs npm packages).
* App is displayed in localhost:4200. Pages: `/` check in, `/list` today's board, `/stats` statistics.
* The terminal prints a link to the Aspire dashboard (logs, traces and the database).

To fill the database with demo data (20 employees, October to now), open the Aspire dashboard, find **api** and click **Seed demo data**. Or run
```
curl -X POST http://localhost:4200/api/dev/seed-demo
```

To run the tests
```
dotnet test
cd web/tito-web
npm install
npm test
```

# Deployment
The app runs on Azure free tiers (App Service, Azure SQL, Static Web Apps). The Azure resources are written in Bicep in [infra/](infra/).

An [Azure DevOps pipeline](pipelines/azure-pipelines.yml) deploys it automatically:
* Every pull request: build and run all tests.
* Every merge to `main`: build and test, deploy to **Dev**, then deploy to **Prod** after approval.

To deploy by hand instead, follow [infra/README.md](infra/README.md).

Live Link (Dev): https://gray-wave-00fb07b0f.4.azurestaticapps.net (free tier: the first visit after a quiet period can take ~30 seconds while the API wakes up)
