import { describe, expect, it } from "vitest";
import { b64urlToBytes, bytesToB64url } from "../src/push/base64url";
import { encryptPayload, vapidJwt } from "../src/push/webpush";

// RFC 8291 Appendix A の例
const rfc = {
  plaintext: "V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  asPublic: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  uaPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  body:
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

describe("encryptPayload", () => {
  it("RFC 8291 の例と同じ暗号文になる", async () => {
    const pub = b64urlToBytes(rfc.asPublic);
    const privateKey = await crypto.subtle.importKey(
      "jwk",
      {
        kty: "EC",
        crv: "P-256",
        d: rfc.asPrivate,
        x: bytesToB64url(pub.slice(1, 33)),
        y: bytesToB64url(pub.slice(33, 65)),
      },
      { name: "ECDH", namedCurve: "P-256" },
      false,
      ["deriveBits"],
    );
    const out = await encryptPayload(b64urlToBytes(rfc.plaintext), rfc.uaPublic, rfc.auth, {
      salt: b64urlToBytes(rfc.salt),
      serverKeys: { privateKey, publicKeyRaw: pub },
    });
    expect(bytesToB64url(out)).toBe(rfc.body);
  });
});

describe("vapidJwt", () => {
  it("送信先のオリジンを aud に入れ、公開鍵で検証できる署名を付ける", async () => {
    const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ])) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
    const jwt = await vapidJwt("https://fcm.googleapis.com/fcm/send/abc", "mailto:a@example.invalid", jwk);
    const [h, p, s] = jwt.split(".");
    const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(p)));
    expect(payload.aud).toBe("https://fcm.googleapis.com");
    expect(payload.sub).toBe("mailto:a@example.invalid");
    const ok = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      pair.publicKey,
      b64urlToBytes(s),
      new TextEncoder().encode(`${h}.${p}`),
    );
    expect(ok).toBe(true);
  });
});
