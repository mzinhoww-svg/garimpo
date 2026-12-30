"use client";

import { useState } from "react";

import { Enviar } from "@/components/cliente";
import { CAMPOS_ESTUDIO } from "@/lib/estudio/campos";

const LONGOS = new Set(["cardapio", "fotos", "sobre"]);

/** Escolhe o modelo e preenche as variáveis próprias dele (as do negócio já vêm sozinhas). */
export function CamposPrevia({ modelos }: { modelos: { id: string; nome: string; extras: string[]; estudio?: boolean }[] }) {
  const [id, setId] = useState(modelos[0]?.id ?? "");
  const m = modelos.find((x) => x.id === id);
  if (!modelos.length) return <p className="text-[14px] text-tinta-3">Nenhum modelo ainda. Importe um em Prévias e modelos.</p>;
  const campos = m?.extras.map((v) => {
    const rotulo = m.estudio ? CAMPOS_ESTUDIO[v as keyof typeof CAMPOS_ESTUDIO] : undefined;
    return (
      <label key={`${m.id}-${v}`} className="block">
        <span className="mb-1 block text-[13px] text-tinta-2">{rotulo ?? <code className="kbd">{`{{${v}}}`}</code>}</span>
        {rotulo && LONGOS.has(v) ? <textarea name={`v_${v}`} rows={v === "cardapio" ? 6 : 3} className="campo" /> : <input name={`v_${v}`} className="campo" />}
      </label>
    );
  });
  return (
    <div className="flex flex-col gap-3">
      <select name="modeloId" value={id} onChange={(e) => setId(e.target.value)} className="campo" aria-label="Modelo">
        {modelos.map((x) => (
          <option key={x.id} value={x.id}>
            {x.nome}
          </option>
        ))}
      </select>
      {m?.estudio ? (
        <details>
          <summary className="cursor-pointer py-2 text-[14px] text-tinta-2">Personalizar: cor, logotipo, fotos e cardápio</summary>
          <p className="mb-3 text-[13px] text-tinta-3">Vazio, o Estúdio escolhe pelo ramo e pelo nome. Preencha só o que for verdade no negócio.</p>
          <div className="flex flex-col gap-3">{campos}</div>
        </details>
      ) : (
        campos
      )}
      <div>
        <Enviar className="btn btn-acao btn-sm">Gerar prévia</Enviar>
      </div>
    </div>
  );
}
