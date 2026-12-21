// vite.config.js
import { defineConfig } from "file:///sessions/rcw-017x65ft7x3xnovmwvgccyms/mnt/mso/node_modules/vite/dist/node/index.js";
import react from "file:///sessions/rcw-017x65ft7x3xnovmwvgccyms/mnt/mso/node_modules/@vitejs/plugin-react/dist/index.js";
var BUILD_ID = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
function swVersionPlugin() {
  const buildId = BUILD_ID;
  return {
    name: "mso-sw-version",
    apply: "build",
    // Runs after all files (including the copied public/sw.js) are written.
    async writeBundle(options) {
      const { readFile, writeFile } = await import("node:fs/promises");
      const { join } = await import("node:path");
      const outDir = options.dir || "dist";
      const swPath = join(outDir, "sw.js");
      try {
        let src = await readFile(swPath, "utf8");
        if (src.includes("__SW_BUILD_ID__")) {
          src = src.replaceAll("__SW_BUILD_ID__", buildId);
          await writeFile(swPath, src);
          console.log(`[mso-sw-version] stamped sw.js cache name \u2192 mso-${buildId}`);
        } else {
          console.warn("[mso-sw-version] __SW_BUILD_ID__ token not found in sw.js \u2014 cache name NOT bumped");
        }
      } catch (e) {
        console.warn("[mso-sw-version] could not stamp sw.js:", e.message);
      }
    }
  };
}
var vite_config_default = defineConfig({
  plugins: [react(), swVersionPlugin()],
  resolve: {
    // Prevent duplicate React instances from ever being resolved into separate
    // module copies. A duplicate React dispatcher makes hooks such as useState
    // fail at runtime with "Cannot read properties of null (reading useState)".
    dedupe: ["react", "react-dom"]
  },
  // Same id as the service-worker cache name, shown in the app as "Version …".
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  server: { port: 5173 },
  esbuild: {
    drop: ["console", "debugger"]
  },
  build: {
    target: "es2015",
    minify: "esbuild",
    rollupOptions: {
      output: {
        /* Split vendor chunks for better caching */
        manualChunks: {
          "react-core": ["react", "react-dom"],
          "react-router": ["react-router-dom"]
        },
        /* Hash filenames for cache busting */
        chunkFileNames: "assets/[name]-[hash].js",
        entryFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]"
      }
    },
    /* Increase chunk size warning limit */
    chunkSizeWarningLimit: 600,
    /* Generate source maps for production debugging */
    sourcemap: false
  },
  /* Preload directives */
  optimizeDeps: {
    include: ["react", "react-dom", "react-router-dom"]
  }
});
export {
  vite_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZS5jb25maWcuanMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImNvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9kaXJuYW1lID0gXCIvc2Vzc2lvbnMvcmN3LTAxN3g2NWZ0N3gzeG5vdm13dmdjY3ltcy9tbnQvbXNvXCI7Y29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2ZpbGVuYW1lID0gXCIvc2Vzc2lvbnMvcmN3LTAxN3g2NWZ0N3gzeG5vdm13dmdjY3ltcy9tbnQvbXNvL3ZpdGUuY29uZmlnLmpzXCI7Y29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2ltcG9ydF9tZXRhX3VybCA9IFwiZmlsZTovLy9zZXNzaW9ucy9yY3ctMDE3eDY1ZnQ3eDN4bm92bXd2Z2NjeW1zL21udC9tc28vdml0ZS5jb25maWcuanNcIjtpbXBvcnQgeyBkZWZpbmVDb25maWcgfSBmcm9tIFwidml0ZVwiXG5pbXBvcnQgcmVhY3QgZnJvbSBcIkB2aXRlanMvcGx1Z2luLXJlYWN0XCJcblxuLyogXHUyNTAwXHUyNTAwIFNlcnZpY2Utd29ya2VyIGNhY2hlLWJ1c3RpbmcgXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXHUyNTAwXG4gICBwdWJsaWMvc3cuanMgaXMgY29waWVkIHZlcmJhdGltIGludG8gdGhlIGJ1aWxkIG91dHB1dCBieSBWaXRlIChmaWxlc1xuICAgaW4gcHVibGljLyBhcmUgbm90IHByb2Nlc3NlZCkuIFRoaXMgcGx1Z2luIHBvc3QtcHJvY2Vzc2VzIHRoZSBlbWl0dGVkXG4gICBzdy5qcyBhbmQgc3dhcHMgdGhlIFwiX19TV19CVUlMRF9JRF9fXCIgdG9rZW4gZm9yIGEgdW5pcXVlIHBlci1idWlsZCBpZCxcbiAgIHNvIENBQ0hFX05BTUUgY2hhbmdlcyBvbiBldmVyeSBwcm9kdWN0aW9uIGJ1aWxkLiBUaGF0IGlzIHdoYXQgZm9yY2VzXG4gICByZXR1cm5pbmcgdXNlcnMgb250byB0aGUgZnJlc2ggSlMgYnVuZGxlIGluc3RlYWQgb2YgYSBzdGFsZSBjYWNoZWQgb25lXG4gICBcdTIwMTQgdGhlIHJvb3QgY2F1c2Ugb2YgXCJJIGRlcGxveWVkIHRoZSBmaXggYnV0IHRoZSBhcHAgc3RpbGwgcnVucyBvbGQgY29kZVxuICAgKHBoYW50b20gc2Vzc2lvbi1leHBpcmVkKVwiLiBObyBtYW51YWwgdmVyc2lvbiBidW1wIGV2ZXIgbmVlZGVkIGFnYWluLiAqL1xuY29uc3QgQlVJTERfSUQgPSBEYXRlLm5vdygpLnRvU3RyaW5nKDM2KSArIFwiLVwiICsgTWF0aC5yYW5kb20oKS50b1N0cmluZygzNikuc2xpY2UoMiwgOClcblxuZnVuY3Rpb24gc3dWZXJzaW9uUGx1Z2luKCkge1xuICBjb25zdCBidWlsZElkID0gQlVJTERfSURcbiAgcmV0dXJuIHtcbiAgICBuYW1lOiBcIm1zby1zdy12ZXJzaW9uXCIsXG4gICAgYXBwbHk6IFwiYnVpbGRcIixcbiAgICAvLyBSdW5zIGFmdGVyIGFsbCBmaWxlcyAoaW5jbHVkaW5nIHRoZSBjb3BpZWQgcHVibGljL3N3LmpzKSBhcmUgd3JpdHRlbi5cbiAgICBhc3luYyB3cml0ZUJ1bmRsZShvcHRpb25zKSB7XG4gICAgICBjb25zdCB7IHJlYWRGaWxlLCB3cml0ZUZpbGUgfSA9IGF3YWl0IGltcG9ydChcIm5vZGU6ZnMvcHJvbWlzZXNcIilcbiAgICAgIGNvbnN0IHsgam9pbiB9ID0gYXdhaXQgaW1wb3J0KFwibm9kZTpwYXRoXCIpXG4gICAgICBjb25zdCBvdXREaXIgPSBvcHRpb25zLmRpciB8fCBcImRpc3RcIlxuICAgICAgY29uc3Qgc3dQYXRoID0gam9pbihvdXREaXIsIFwic3cuanNcIilcbiAgICAgIHRyeSB7XG4gICAgICAgIGxldCBzcmMgPSBhd2FpdCByZWFkRmlsZShzd1BhdGgsIFwidXRmOFwiKVxuICAgICAgICBpZiAoc3JjLmluY2x1ZGVzKFwiX19TV19CVUlMRF9JRF9fXCIpKSB7XG4gICAgICAgICAgc3JjID0gc3JjLnJlcGxhY2VBbGwoXCJfX1NXX0JVSUxEX0lEX19cIiwgYnVpbGRJZClcbiAgICAgICAgICBhd2FpdCB3cml0ZUZpbGUoc3dQYXRoLCBzcmMpXG4gICAgICAgICAgY29uc29sZS5sb2coYFttc28tc3ctdmVyc2lvbl0gc3RhbXBlZCBzdy5qcyBjYWNoZSBuYW1lIFx1MjE5MiBtc28tJHtidWlsZElkfWApXG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgY29uc29sZS53YXJuKFwiW21zby1zdy12ZXJzaW9uXSBfX1NXX0JVSUxEX0lEX18gdG9rZW4gbm90IGZvdW5kIGluIHN3LmpzIFx1MjAxNCBjYWNoZSBuYW1lIE5PVCBidW1wZWRcIilcbiAgICAgICAgfVxuICAgICAgfSBjYXRjaCAoZSkge1xuICAgICAgICBjb25zb2xlLndhcm4oXCJbbXNvLXN3LXZlcnNpb25dIGNvdWxkIG5vdCBzdGFtcCBzdy5qczpcIiwgZS5tZXNzYWdlKVxuICAgICAgfVxuICAgIH0sXG4gIH1cbn1cblxuZXhwb3J0IGRlZmF1bHQgZGVmaW5lQ29uZmlnKHtcbiAgcGx1Z2luczogW3JlYWN0KCksIHN3VmVyc2lvblBsdWdpbigpXSxcbiAgcmVzb2x2ZToge1xuICAgIC8vIFByZXZlbnQgZHVwbGljYXRlIFJlYWN0IGluc3RhbmNlcyBmcm9tIGV2ZXIgYmVpbmcgcmVzb2x2ZWQgaW50byBzZXBhcmF0ZVxuICAgIC8vIG1vZHVsZSBjb3BpZXMuIEEgZHVwbGljYXRlIFJlYWN0IGRpc3BhdGNoZXIgbWFrZXMgaG9va3Mgc3VjaCBhcyB1c2VTdGF0ZVxuICAgIC8vIGZhaWwgYXQgcnVudGltZSB3aXRoIFwiQ2Fubm90IHJlYWQgcHJvcGVydGllcyBvZiBudWxsIChyZWFkaW5nIHVzZVN0YXRlKVwiLlxuICAgIGRlZHVwZTogW1wicmVhY3RcIiwgXCJyZWFjdC1kb21cIl0sXG4gIH0sXG4gIC8vIFNhbWUgaWQgYXMgdGhlIHNlcnZpY2Utd29ya2VyIGNhY2hlIG5hbWUsIHNob3duIGluIHRoZSBhcHAgYXMgXCJWZXJzaW9uIFx1MjAyNlwiLlxuICBkZWZpbmU6IHsgX19CVUlMRF9JRF9fOiBKU09OLnN0cmluZ2lmeShCVUlMRF9JRCkgfSxcbiAgc2VydmVyOiB7IHBvcnQ6IDUxNzMgfSxcbiAgZXNidWlsZDoge1xuICAgIGRyb3A6IFtcImNvbnNvbGVcIiwgXCJkZWJ1Z2dlclwiXSxcbiAgfSxcbiAgYnVpbGQ6IHtcbiAgICB0YXJnZXQ6IFwiZXMyMDE1XCIsXG4gICAgbWluaWZ5OiBcImVzYnVpbGRcIixcbiAgICByb2xsdXBPcHRpb25zOiB7XG4gICAgICBvdXRwdXQ6IHtcbiAgICAgICAgLyogU3BsaXQgdmVuZG9yIGNodW5rcyBmb3IgYmV0dGVyIGNhY2hpbmcgKi9cbiAgICAgICAgbWFudWFsQ2h1bmtzOiB7XG4gICAgICAgICAgXCJyZWFjdC1jb3JlXCI6ICAgW1wicmVhY3RcIiwgXCJyZWFjdC1kb21cIl0sXG4gICAgICAgICAgXCJyZWFjdC1yb3V0ZXJcIjogW1wicmVhY3Qtcm91dGVyLWRvbVwiXSxcbiAgICAgICAgfSxcbiAgICAgICAgLyogSGFzaCBmaWxlbmFtZXMgZm9yIGNhY2hlIGJ1c3RpbmcgKi9cbiAgICAgICAgY2h1bmtGaWxlTmFtZXM6ICBcImFzc2V0cy9bbmFtZV0tW2hhc2hdLmpzXCIsXG4gICAgICAgIGVudHJ5RmlsZU5hbWVzOiAgXCJhc3NldHMvW25hbWVdLVtoYXNoXS5qc1wiLFxuICAgICAgICBhc3NldEZpbGVOYW1lczogIFwiYXNzZXRzL1tuYW1lXS1baGFzaF1bZXh0bmFtZV1cIixcbiAgICAgIH0sXG4gICAgfSxcbiAgICAvKiBJbmNyZWFzZSBjaHVuayBzaXplIHdhcm5pbmcgbGltaXQgKi9cbiAgICBjaHVua1NpemVXYXJuaW5nTGltaXQ6IDYwMCxcbiAgICAvKiBHZW5lcmF0ZSBzb3VyY2UgbWFwcyBmb3IgcHJvZHVjdGlvbiBkZWJ1Z2dpbmcgKi9cbiAgICBzb3VyY2VtYXA6IGZhbHNlLFxuICB9LFxuICAvKiBQcmVsb2FkIGRpcmVjdGl2ZXMgKi9cbiAgb3B0aW1pemVEZXBzOiB7XG4gICAgaW5jbHVkZTogW1wicmVhY3RcIiwgXCJyZWFjdC1kb21cIiwgXCJyZWFjdC1yb3V0ZXItZG9tXCJdLFxuICB9LFxufSlcbiJdLAogICJtYXBwaW5ncyI6ICI7QUFBNFQsU0FBUyxvQkFBb0I7QUFDelYsT0FBTyxXQUFXO0FBVWxCLElBQU0sV0FBVyxLQUFLLElBQUksRUFBRSxTQUFTLEVBQUUsSUFBSSxNQUFNLEtBQUssT0FBTyxFQUFFLFNBQVMsRUFBRSxFQUFFLE1BQU0sR0FBRyxDQUFDO0FBRXRGLFNBQVMsa0JBQWtCO0FBQ3pCLFFBQU0sVUFBVTtBQUNoQixTQUFPO0FBQUEsSUFDTCxNQUFNO0FBQUEsSUFDTixPQUFPO0FBQUE7QUFBQSxJQUVQLE1BQU0sWUFBWSxTQUFTO0FBQ3pCLFlBQU0sRUFBRSxVQUFVLFVBQVUsSUFBSSxNQUFNLE9BQU8sa0JBQWtCO0FBQy9ELFlBQU0sRUFBRSxLQUFLLElBQUksTUFBTSxPQUFPLFdBQVc7QUFDekMsWUFBTSxTQUFTLFFBQVEsT0FBTztBQUM5QixZQUFNLFNBQVMsS0FBSyxRQUFRLE9BQU87QUFDbkMsVUFBSTtBQUNGLFlBQUksTUFBTSxNQUFNLFNBQVMsUUFBUSxNQUFNO0FBQ3ZDLFlBQUksSUFBSSxTQUFTLGlCQUFpQixHQUFHO0FBQ25DLGdCQUFNLElBQUksV0FBVyxtQkFBbUIsT0FBTztBQUMvQyxnQkFBTSxVQUFVLFFBQVEsR0FBRztBQUMzQixrQkFBUSxJQUFJLHdEQUFtRCxPQUFPLEVBQUU7QUFBQSxRQUMxRSxPQUFPO0FBQ0wsa0JBQVEsS0FBSyx3RkFBbUY7QUFBQSxRQUNsRztBQUFBLE1BQ0YsU0FBUyxHQUFHO0FBQ1YsZ0JBQVEsS0FBSywyQ0FBMkMsRUFBRSxPQUFPO0FBQUEsTUFDbkU7QUFBQSxJQUNGO0FBQUEsRUFDRjtBQUNGO0FBRUEsSUFBTyxzQkFBUSxhQUFhO0FBQUEsRUFDMUIsU0FBUyxDQUFDLE1BQU0sR0FBRyxnQkFBZ0IsQ0FBQztBQUFBLEVBQ3BDLFNBQVM7QUFBQTtBQUFBO0FBQUE7QUFBQSxJQUlQLFFBQVEsQ0FBQyxTQUFTLFdBQVc7QUFBQSxFQUMvQjtBQUFBO0FBQUEsRUFFQSxRQUFRLEVBQUUsY0FBYyxLQUFLLFVBQVUsUUFBUSxFQUFFO0FBQUEsRUFDakQsUUFBUSxFQUFFLE1BQU0sS0FBSztBQUFBLEVBQ3JCLFNBQVM7QUFBQSxJQUNQLE1BQU0sQ0FBQyxXQUFXLFVBQVU7QUFBQSxFQUM5QjtBQUFBLEVBQ0EsT0FBTztBQUFBLElBQ0wsUUFBUTtBQUFBLElBQ1IsUUFBUTtBQUFBLElBQ1IsZUFBZTtBQUFBLE1BQ2IsUUFBUTtBQUFBO0FBQUEsUUFFTixjQUFjO0FBQUEsVUFDWixjQUFnQixDQUFDLFNBQVMsV0FBVztBQUFBLFVBQ3JDLGdCQUFnQixDQUFDLGtCQUFrQjtBQUFBLFFBQ3JDO0FBQUE7QUFBQSxRQUVBLGdCQUFpQjtBQUFBLFFBQ2pCLGdCQUFpQjtBQUFBLFFBQ2pCLGdCQUFpQjtBQUFBLE1BQ25CO0FBQUEsSUFDRjtBQUFBO0FBQUEsSUFFQSx1QkFBdUI7QUFBQTtBQUFBLElBRXZCLFdBQVc7QUFBQSxFQUNiO0FBQUE7QUFBQSxFQUVBLGNBQWM7QUFBQSxJQUNaLFNBQVMsQ0FBQyxTQUFTLGFBQWEsa0JBQWtCO0FBQUEsRUFDcEQ7QUFDRixDQUFDOyIsCiAgIm5hbWVzIjogW10KfQo=
