import { loadSculta } from "./vendor/lib/edge.mjs";
self.onmessage = async ({ data: { code, format } }) => {
  let session;
  try {
    const engine = await loadSculta();
    session = engine.createSession();
    const result = session.eval(code, { strict: true, unit: "mm" });
    if (!result.ok) throw Error(result.text);
    if (!/\bunit=mm\b/.test(result.text.split("\n")[0]))
      throw Error("Use millimetres for this workspace.");
    const watertight = Object.values(result.parts).every(
      (part) => part.watertight,
    );
    const bytes = session.exportSceneBytes(format || "stl");
    if (!bytes.length)
      throw Error("The model contains no exportable geometry.");
    self.postMessage({ bytes, watertight, spec: engine.spec() }, [
      bytes.buffer,
    ]);
  } catch (e) {
    self.postMessage({ error: e.message });
  } finally {
    session?.free();
  }
};
