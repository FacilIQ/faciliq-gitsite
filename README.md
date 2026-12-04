# faciliq-gitsite

FacilIQ front end as a static SPA, deployed as a BlueStep GitSite (Config: https://gitconfigfaciliq.faciliq.net/). Data and rules live in the FacilIQ Maestro endpoint on the org; this repo is only the front end.

```
npm install
npm run dev      # local dev server
npm run build    # emits index.html + assets/ at the repo root: commit them
git push         # a push to main redeploys the site (GitHub webhook)
```
