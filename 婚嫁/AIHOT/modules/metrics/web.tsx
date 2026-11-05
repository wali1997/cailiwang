// 婚嫁指标层接进网页的插口：电脑侧栏和手机底栏各一个入口（页面本身在 module.ts 里登记）。
import { defineWebModule } from "@aihot/web/modules";
import { IconChart } from "@aihot/web/components/icons";

export const metricsWeb = defineWebModule({
  name: "metrics",
  sidebar: { section: "数据", items: [{ to: "/metrics", label: "婚嫁指标", icon: IconChart }] },
  tabs: [{ key: "metrics", to: "/metrics", label: "指标", icon: IconChart }],
});
