import { viewport } from "./orbit.mjs";
import { initial, interpret, plate } from "./parts.mjs";
const $ = (id) => document.getElementById(id),
  view = viewport(document.querySelector("canvas"));
const keyName = "sculta.studio.v1",
  starter = { name: initial.name, params: initial, code: plate(initial) };
let versions = [starter],
  messages = [],
  spec = "",
  busy = false,
  key = "",
  model = "gpt-4.1-mini",
  urls = [];
try {
  const saved = JSON.parse(localStorage.getItem(keyName));
  if (
    saved?.versions?.length &&
    saved.versions.every((v) => typeof v.code === "string") &&
    Array.isArray(saved.messages)
  ) {
    versions = saved.versions;
    messages = saved.messages;
  }
} catch {}
const current = () => versions.at(-1);
function save() {
  try {
    localStorage.setItem(
      keyName,
      JSON.stringify({
        versions: versions.slice(-25),
        messages: messages.slice(-75),
      }),
    );
  } catch {}
}
function bubble(role, text) {
  const b = document.createElement("div");
  b.className = "bubble " + role;
  b.textContent = text;
  $("history").append(b);
  $("history").scrollTop = $("history").scrollHeight;
}
function say(role, text) {
  messages.push({ role, text });
  bubble(role, text);
  save();
}
function lock(on, label = "") {
  busy = on;
  for (const el of document.querySelectorAll(
    "#send,#export,.chips button,#source,#connect",
  ))
    el.disabled = on;
  $("status").textContent = label;
}
function compute(code, format) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL("./worker.mjs", import.meta.url), {
      type: "module",
    });
    const finish = (fn, x) => {
      clearTimeout(timer);
      w.terminate();
      fn(x);
    };
    const timer = setTimeout(
      () => finish(reject, Error("Model timed out. Try a simpler part.")),
      15000,
    );
    w.onmessage = ({ data }) =>
      data.error ? finish(reject, Error(data.error)) : finish(resolve, data);
    w.onerror = (e) =>
      finish(reject, Error(e.message || "Could not load the modeling engine."));
    w.postMessage({ code, format });
  });
}
async function display(v) {
  const result = await compute(v.code, "stl");
  const size = view(result.bytes);
  spec = result.spec;
  $("name").textContent = v.name;
  $("dims").textContent = size.map((x) => +x.toFixed(2)).join(" × ") + " mm";
  $("health").textContent = result.watertight
    ? "● Watertight"
    : "Geometry loaded";
}
function sheet(title) {
  $("dialogTitle").textContent = title;
  $("body").replaceChildren();
  if (!$("sheet").open) $("sheet").showModal();
  return $("body");
}
function element(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
$("close").onclick = () => $("sheet").close();
$("sheet").onclose = () => {
  urls.forEach(URL.revokeObjectURL);
  urls = [];
  $("body").replaceChildren();
};
$("connect").onclick = () => {
  const body = sheet("AI connection");
  body.append(
    element(
      "p",
      "Free-form requests send your prompt and current model source directly to OpenAI using your own API key. The key stays in memory until you disconnect or reload. Local plate edits work without it.",
    ),
  );
  const input = element("input", "");
  input.type = "password";
  input.autocomplete = "off";
  input.placeholder = "OpenAI API key";
  input.setAttribute("aria-label", input.placeholder);
  const field = element("label", "Model");
  const m = element("input", "");
  m.value = model;
  field.append(m);
  const apply = element("button", "Connect");
  apply.onclick = () => {
    if (!input.value.trim() || !m.value.trim()) return;
    key = input.value.trim();
    model = m.value.trim();
    $("connect").textContent = "AI connected";
    $("sheet").close();
  };
  body.append(input, field, apply);
  if (key) {
    const off = element("button", "Disconnect");
    off.onclick = () => {
      key = "";
      $("connect").textContent = "Connect AI";
      $("sheet").close();
    };
    body.append(off);
  }
};
$("source").onclick = () => {
  const b = sheet("Model source");
  b.append(element("pre", current().code));
  const a = element("a", "Sculta engine source · GPL-3.0-or-later");
  a.href =
    "https://github.com/wrong-nebula/sculta/tree/badf9bafecaca4e6afd0f90ede0dd746c71b9022";
  b.append(a);
};
$("export").onclick = () => {
  const b = sheet("Export model");
  const v = current();
  b.append(
    element("p", "Choose a format, then tap the file to save or share it."),
  );
  for (const fmt of ["stl", "step", "3mf", "glb", "sculta"]) {
    const btn = element("button", fmt.toUpperCase());
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        const data =
          fmt === "sculta" ? v.code : (await compute(v.code, fmt)).bytes;
        if (!btn.isConnected) return;
        const href = URL.createObjectURL(
          new Blob([data], {
            type: fmt === "sculta" ? "text/plain" : "application/octet-stream",
          }),
        );
        urls.push(href);
        const filename =
          (v.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "part") +
          "." +
          fmt;
        const a = element("a", "Save " + filename);
        a.href = href;
        a.download = filename;
        a.className = "download";
        btn.replaceWith(a);
      } catch (e) {
        btn.disabled = false;
        b.append(element("p", e.message));
      }
    };
    b.append(btn);
  }
};
async function askAI(prompt) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(45000),
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            'You design 3D parts. Return JSON {name,code} with a complete Sculta-Pipe model in mm. Use units("mm"). For missing dimensions choose sensible defaults. For a question or clarification return {answer} instead. Reference:\n' +
            spec,
        },
        {
          role: "user",
          content: JSON.stringify({
            current_model: current().code,
            recent_chat: messages.slice(-7, -1),
            request: prompt,
          }),
        },
      ],
    }),
  });
  if (!response.ok)
    throw Error(
      "OpenAI request failed (" +
        response.status +
        "). Check the key, model and API balance in Connect AI.",
    );
  const payload = await response.json();
  return JSON.parse(payload.choices[0].message.content);
}
async function submit(input) {
  const text = input.trim();
  if (!text || busy) return;
  $("prompt").value = "";
  say("user", text);
  lock(true, "Working…");
  try {
    if (/^undo[.!]?$/i.test(text)) {
      if (versions.length < 2) throw Error("This is the first version.");
      await display(versions.at(-2));
      versions.pop();
      say("assistant", "Restored the previous model.");
      return;
    }
    let v;
    const p = interpret(text, current().params);
    if (p) v = { name: p.name, params: p, code: plate(p) };
    else if (/^(units\(|[a-z_]\w*\s*=)/i.test(text)) {
      if (/units\s*\(\s*["'](?!mm["'])/i.test(text))
        throw Error("Use millimetres for this workspace.");
      v = { name: "Custom part", code: text };
    } else if (key) {
      const a = await askAI(text);
      if (typeof a.answer === "string") {
        say("assistant", a.answer);
        return;
      }
      if (typeof a.code !== "string" || !a.code.trim())
        throw Error("The AI returned an empty model.");
      v = { name: String(a.name || "Custom part").slice(0, 60), code: a.code };
    } else {
      say(
        "assistant",
        "Local commands include “80 × 30 × 5 mm plate with 4 holes”, “make it 8 mm thick”, and “make the holes 5 mm wide”. You can also paste Sculta-Pipe, or connect AI for free-form designs.",
      );
      return;
    }
    await display(v);
    versions.push(v);
    say(
      "assistant",
      v.name +
        " · " +
        $("dims").textContent +
        (p ? " · " + p.holes + " holes" : "") +
        ".",
    );
  } catch (e) {
    say("assistant", String(e.message).slice(0, 700));
  } finally {
    lock(false);
  }
}
$("composer").onsubmit = (e) => {
  e.preventDefault();
  submit($("prompt").value);
};
$("prompt").onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    submit(e.target.value);
  }
};
document
  .querySelectorAll(".chips button")
  .forEach((b) => (b.onclick = () => submit(b.textContent)));
if (!messages.length)
  say(
    "assistant",
    "Your starting plate is 60 × 24 × 4 mm with two 4 mm holes. What would you like to change?",
  );
else messages.forEach((m) => bubble(m.role, m.text));
lock(true, "Loading Sculta…");
try {
  await display(current());
} catch (e) {
  say("assistant", "Preview failed: " + e.message);
} finally {
  lock(false);
}
