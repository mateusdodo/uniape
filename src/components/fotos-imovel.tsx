import { useEffect, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { validarFotos } from "@/lib/convivencia";
import { toast } from "sonner";

export function FotosImovel({ files, onChange, disabled }: { files: File[]; onChange: (files: File[]) => void; disabled: boolean }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const next = files.map((f) => URL.createObjectURL(f));
    setUrls(next);
    return () => next.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);
  return <fieldset className="space-y-3">
    <legend className="font-mono text-xs uppercase">Fotos do imóvel · {files.length}/5</legend>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {urls.map((url, i) => <div key={url} className="relative aspect-[4/3] overflow-hidden rounded-sm bg-muted">
        <img src={url} alt={`Foto ${i + 1} do anúncio`} className="h-full w-full object-cover" />
        <Button type="button" size="icon" variant="secondary" disabled={disabled} aria-label={`Remover foto ${i + 1}`} className="absolute right-1 top-1" onClick={() => onChange(files.filter((_, n) => n !== i))}><X /></Button>
        {i === 0 && <span className="absolute bottom-0 left-0 bg-background px-2 py-1 text-xs">Capa</span>}
      </div>)}
    </div>
    <label className={`inline-flex items-center gap-2 border border-input px-4 py-3 text-sm ${disabled ? "opacity-50" : "cursor-pointer hover:border-primary"}`}>
      <ImagePlus className="size-4" /> Adicionar fotos
      <input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={disabled || files.length >= 5} className="sr-only" onChange={(e) => {
        const added = Array.from(e.target.files ?? []);
        try { validarFotos(added, files.length); onChange([...files, ...added]); } catch (err) { toast.error(err instanceof Error ? err.message : "Fotos inválidas."); }
        e.target.value = "";
      }} />
    </label>
    <p className="text-xs text-muted-foreground">Até 5 fotos · JPG, PNG ou WebP · 5 MB por foto</p>
  </fieldset>;
}