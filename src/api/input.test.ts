import assert from "node:assert/strict";
import { once } from "node:events";
import { request } from "node:http";
import { AddressInfo } from "node:net";
import { test } from "node:test";
import { createApp } from "./server";

const cases = [
  ["обрыв JSON", "application/json", '{"context":', "Некорректный JSON"],
  ["контекст-массив", "application/json", '{"context":[]}', "context должен быть JSON-объектом"],
  ["строковый контекст", "application/json", '{"context":"{}"}', "context должен быть JSON-объектом"],
  ["потоковое тело с другим MIME", "text/plain", '{"context":{}}', "Ожидается JSON-объект"],
];

for (const [label, contentType, body, error] of cases) {
  test("HTTP отклоняет ввод до обращения к БД — " + label, async t => {
    const server = createApp().listen(0, "127.0.0.1");
    t.after(() => new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve())));
    await once(server, "listening");
    // Invalid id also prevents a database read if the media-type check regresses.
    const id = contentType === "text/plain" ? "invalid" : "1";
    const req = request({ hostname: "127.0.0.1", port: (server.address() as AddressInfo).port,
      path: "/api/scripts/" + id + "/execute", method: "POST", headers: { "Content-Type": contentType } });
    const response = once(req, "response");
    req.write(body);
    req.end();
    const [res] = await response;
    let payload = "";
    res.setEncoding("utf8");
    for await (const chunk of res) payload += chunk;
    assert.equal(res.statusCode, 400);
    assert.deepEqual(JSON.parse(payload), { ok: false, error });
  });
}
