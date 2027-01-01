"use client";
import { useEffect, useRef, useState } from "react";
import { ScanBarcode, Search } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { type Food, type Serving, portion } from "@/lib/nutrition/food";

function Scanner({ done, close }: { done: (v: string) => void; close: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true,
      stream: MediaStream | undefined,
      reader: import("@zxing/library").BrowserMultiFormatReader | undefined;
    function stop() {
      active = false;
      reader?.reset();
      stream?.getTracks().forEach((t) => t.stop());
    }
    async function start() {
      const { BrowserMultiFormatReader, DecodeHintType, BarcodeFormat } = await import("@zxing/library");
      if (!active) return;
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (!active || !video.current) {
        stop();
        return;
      }
      reader = new BrowserMultiFormatReader(
        new Map([
          [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A]],
        ]),
      );
      await reader.decodeFromStream(stream, video.current, (r) => {
        if (active && r) {
          stop();
          done(r.getText());
        }
      });
    }
    void start().catch(() => {
      if (active) setFailed(true);
      stop();
    });
    return stop;
  }, [done]);
  return (
    <div>
      {failed ? (
        <p role="alert">Camera unavailable. Enter the barcode below.</p>
      ) : (
        <video muted playsInline ref={video} className="w-full max-h-60 rounded-lg" />
      )}
      <Button type="button" variant="outline" onClick={close}>
        Close camera
      </Button>
    </div>
  );
}
export function FoodSearch({ add }: { add: (f: Serving) => void }) {
  const [mode, setMode] = useState<"common" | "packaged" | "barcode">("common"),
    [text, setText] = useState(""),
    [scan, setScan] = useState(false);
  const [results, setResults] = useState<Food[]>([]),
    [selected, select] = useState<Food>(),
    [amount, setAmount] = useState("100");
  const [status, setStatus] = useState("");
  const serial = useRef(0);
  async function search(source: typeof mode, q: string) {
    const id = ++serial.current;
    setResults([]);
    select(undefined);
    if (q.trim().length < 2) {
      setStatus("Enter at least two characters.");
      return;
    }
    setStatus("Searching…");
    try {
      const r = await fetch("/api/foods", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ source, q }),
      });
      const data = await r.json();
      if (id !== serial.current) return;
      if (!r.ok) {
        setStatus(
          r.status === 429
            ? "Wait a few seconds before searching again."
            : r.status === 422
              ? "Check the name or barcode."
              : "Search unavailable. Enter the label manually.",
        );
        return;
      }
      setResults(data.foods);
      setStatus(
        data.foods.length
          ? "Choose a match. Values are per 100 g or 100 mL."
          : "No complete match. Try a different name or enter the label manually.",
      );
    } catch {
      if (id === serial.current) setStatus("Search unavailable. You can still enter the values manually.");
    }
  }
  const useCode = useRef((code: string) => {
    setScan(false);
    setText(code);
    void search("barcode", code);
  });
  const [unit, setUnit] = useState("g");
  const valid = /^\d+(\.\d+)?$/.test(amount) && Number(amount) > 0 && Number(amount) <= 10000;
  const scaled = selected && valid ? portion(selected, Number(amount) / 100) : null;
  return (
    <section className="space-y-3 rounded-xl border p-3">
      <div className="flex flex-wrap gap-2">
        {(["common", "packaged", "barcode"] as const).map((v, i) => (
          <Button
            key={v}
            type="button"
            variant={mode === v ? "secondary" : "ghost"}
            aria-pressed={mode === v}
            onClick={() => {
              serial.current++;
              setMode(v);
              setText("");
              setResults([]);
              select(undefined);
              setStatus("");
              setScan(false);
            }}
          >
            {["Common foods", "Packaged", "Barcode"][i]}
          </Button>
        ))}
      </div>
      {mode === "common" ? (
        <p className="text-sm text-muted-foreground">USDA FoodData Central · SR Legacy, 2018 · per 100 g</p>
      ) : (
        <p className="text-sm text-muted-foreground">
          Only the search term or barcode goes to{" "}
          <a
            className="underline"
            href="https://world.openfoodfacts.org/terms-of-use"
            target="_blank"
            rel="noreferrer"
          >
            Open Food Facts (ODbL)
          </a>
          . Check the package label and units before saving.
        </p>
      )}
      {mode === "barcode" &&
        (scan ? (
          <Scanner done={useCode.current} close={() => setScan(false)} />
        ) : (
          <Button type="button" variant="outline" onClick={() => setScan(true)}>
            <ScanBarcode size={20} />
            Scan barcode
          </Button>
        ))}
      <div className="flex gap-2">
        <Input
          className="min-w-0"
          aria-label="Find food"
          value={text}
          maxLength={80}
          inputMode={mode === "barcode" ? "numeric" : "text"}
          placeholder={
            mode === "barcode" ? "Enter barcode" : mode === "common" ? "Try chicken breast" : "Try Weet-Bix"
          }
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void search(mode, text);
            }
          }}
          onChange={(e) => {
            serial.current++;
            setText(e.target.value);
            setResults([]);
            select(undefined);
            setStatus("");
          }}
        />
        <Button type="button" aria-label="Search foods" onClick={() => void search(mode, text)}>
          <Search size={20} />
        </Button>
      </div>
      <p role="status" className="text-sm">
        {status}
      </p>
      {!selected && (
        <div className="max-h-56 overflow-auto divide-y">
          {results.map((f, i) => (
            <button
              key={i}
              type="button"
              className="block w-full text-left py-3 hover:text-accent"
              onClick={() => {
                select(f);
                setAmount("100");
                setUnit("g");
                setStatus("");
              }}
            >
              {f.name}
              <span className="block text-sm text-muted-foreground">
                {f.au ? "AU · " : ""}
                {Math.round(f.kcal)} kcal · {f.protein.toFixed(1)} g protein {f.code && " · " + f.code}
              </span>
            </button>
          ))}
        </div>
      )}
      {selected && (
        <div className="space-y-2">
          <strong>{selected.name}</strong>
          <label className="block">
            {mode === "common" ? "Serving (g)" : "Serving (g or mL as labelled)"}
            <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          {mode !== "common" && (
            <label className="block">
              Label basis
              <select
                className="ml-2 rounded-lg bg-background border p-2"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              >
                <option value="g">Per 100 g</option>
                <option value="mL">Per 100 mL</option>
              </select>
            </label>
          )}
          {scaled ? (
            <p>
              {scaled.kcal} kcal · {scaled.protein} g protein · {scaled.carbs} g carbs · {scaled.fat} g fat
            </p>
          ) : (
            <p>Enter a serving up to 10,000.</p>
          )}
          <Button
            type="button"
            disabled={!scaled}
            onClick={() => {
              if (scaled) {
                add({
                  ...scaled,
                  name: selected.name.slice(0, 260) + " (" + Number(amount) + " " + unit + ")",
                });
                select(undefined);
                setResults([]);
                setText("");
                setStatus("");
              }
            }}
          >
            Add ingredient
          </Button>{" "}
          <Button type="button" variant="ghost" onClick={() => select(undefined)}>
            Back
          </Button>
        </div>
      )}
    </section>
  );
}
