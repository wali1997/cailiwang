// 婚嫁指标层的地址：页面在 /metrics，数据接口在 /api/site/metrics（server.ts 注册，网页服务与内部路由
// 按 apiPaths 把这条地址交给 api 进程）。
import { defineModule } from "@aihot/contracts/modules";

export const metrics = defineModule({
  name: "metrics",
  pages: [{ path: "metrics", file: "web/metrics.tsx" }],
  apiPaths: [/^\/api\/site\/metrics$/],
});
