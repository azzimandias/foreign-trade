import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  server: { host: "localhost", port: 3010, strictPort: true },
  preview: { host: "localhost", port: 3010, strictPort: true },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id))
            return "react";
          if (/node_modules\/(rc-|@rc-component\/|@ant-design\/)/.test(id))
            return "controls";
        },
      },
    },
  },
});
