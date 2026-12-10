"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ScanBarcode } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { lookupVariants } from "@/features/catalog/product-actions";
import { useBarcodeScanner } from "@/hooks/use-barcode-scanner";

export const OPEN_SCAN_EVENT = "app:open-scan";

type BarcodeDetectorLike = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
  }
}

/** Global scan handling: HID scanner bursts anywhere + a scan dialog (manual / camera). */
export function ScanHandler({ orgSlug, orgId, canCreate }: { orgSlug: string; orgId: string; canCreate: boolean }) {
  const t = useTranslations("scan");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState("");
  const [camera, setCamera] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  const handle = useCallback(
    async (code: string) => {
      const hits = await lookupVariants(orgId, code, 5);
      const exact = hits.find((h) => h.exact);
      if (exact) {
        setOpen(false);
        router.push(`/${orgSlug}/products/${exact.product_id}`);
        return;
      }
      toast.warning(t("notFound", { code }), {
        action: canCreate
          ? { label: t("createWith"), onClick: () => router.push(`/${orgSlug}/products/new?barcode=${encodeURIComponent(code)}`) }
          : undefined,
      });
    },
    [orgId, orgSlug, router, t, canCreate],
  );

  useBarcodeScanner({ onScan: handle });

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_SCAN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SCAN_EVENT, onOpen);
  }, []);

  // Camera scanning via the native BarcodeDetector API (Chrome/Edge/Android).
  useEffect(() => {
    if (!open || !camera || !window.BarcodeDetector) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    const detector = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "code_128", "qr_code"] });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        while (!stopped && video.current) {
          const codes = await detector.detect(video.current).catch(() => []);
          if (codes[0]?.rawValue) {
            stopped = true;
            await handle(codes[0].rawValue);
            break;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        toast.error(t("cameraError"));
        setCamera(false);
      }
    })();
    return () => {
      stopped = true;
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [open, camera, handle, t]);

  const supportsCamera = typeof window !== "undefined" && !!window.BarcodeDetector;

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setCamera(false); }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-heading"><ScanBarcode className="size-5" />{t("title")}</DialogTitle>
        </DialogHeader>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (manual.trim()) void handle(manual.trim());
          }}
        >
          <Input autoFocus value={manual} onChange={(e) => setManual(e.target.value)} placeholder={t("placeholder")} className="font-mono" />
          <Button type="submit">{t("find")}</Button>
        </form>
        {supportsCamera && (
          camera ? (
            <video ref={video} className="aspect-video w-full rounded-lg bg-black" muted playsInline />
          ) : (
            <Button variant="outline" onClick={() => setCamera(true)}><Camera className="size-4" />{t("useCamera")}</Button>
          )
        )}
        <p className="text-xs text-muted-foreground">{t("hint")}</p>
      </DialogContent>
    </Dialog>
  );
}
