// The registry's HTML switchers reference the host's EffectCN menu and class helper.
export const registryAliases = () => ({
  "@/components/effectcn/menu": decodeURIComponent(
    new URL("../components/effectcn/menu.ts", import.meta.url).pathname,
  ),
  cn: decodeURIComponent(new URL("./cn.ts", import.meta.url).pathname),
});
