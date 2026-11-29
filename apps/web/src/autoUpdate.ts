export function startAutoUpdate() {
  const build = document.querySelector<HTMLMetaElement>(
    'meta[name="pulso-build"]',
  )?.content;
  if (!build || !("serviceWorker" in navigator)) return;

  const workers = navigator.serviceWorker;
  let attempted: string | undefined;
  let checking = false;

  function checkController() {
    const worker = workers.controller;
    const url = new URL(location.href);
    if (
      !worker ||
      document.visibilityState !== "visible" ||
      !document.querySelector(".workspace") ||
      document.querySelector("dialog[open]") ||
      url.pathname !== "/" ||
      url.searchParams.has("connect") ||
      checking
    )
      return;
    checking = true;
    const channel = new MessageChannel();
    const finish = () => {
      clearTimeout(timeout);
      channel.port1.close();
      checking = false;
    };
    const timeout = window.setTimeout(finish, 1500);
    channel.port1.onmessage = ({ data }) => {
      finish();
      if (
        worker !== workers.controller ||
        data?.type !== "PULSO_VERSION" ||
        typeof data.build !== "string" ||
        !/^[a-f0-9]{12}$/.test(data.build) ||
        data.build === build ||
        data.build === attempted ||
        url.searchParams.get("__pulso_auto") === data.build ||
        document.visibilityState !== "visible" ||
        document.querySelector("dialog[open]")
      )
        return;
      attempted = data.build;
      url.searchParams.set("__pulso_auto", data.build);
      location.replace(url.href);
    };
    try {
      worker.postMessage({ type: "PULSO_VERSION" }, [channel.port2]);
    } catch {
      finish();
    }
  }

  const registration = workers.register("/sw.js", { updateViaCache: "none" });
  const update = () => {
    if (document.visibilityState !== "visible") return;
    void registration
      .then((registered) => registered.update())
      .catch(() => {})
      .finally(checkController);
  };
  workers.addEventListener("controllerchange", checkController);
  window.addEventListener("focus", update);
  window.addEventListener("online", update);
  document.addEventListener("visibilitychange", update);
  window.setInterval(update, 60_000);
  document.addEventListener("close", checkController, true);
  update();
}
