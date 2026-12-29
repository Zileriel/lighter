import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/e2e',timeout:45000,workers:1,
  use:{baseURL:'http://127.0.0.1:5199',browserName:'chromium',viewport:{width:1440,height:900},trace:'retain-on-failure'},
  webServer:{command:'npm run dev',url:'http://127.0.0.1:5199/api/status',reuseExistingServer:false,timeout:30000,
    env:{PORT:'5199',PIXEL_DATA_DIR:'dist/test-projects',OPENAI_API_KEY:'',OPENAI_BASE_URL:''}},
  outputDir:'dist/test-results'
});
