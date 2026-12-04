import { useEffect, useMemo, useState } from "react";
import { X, Loader2, ClipboardCheck, FileDown, Paperclip, Trash2, ChevronDown } from "lucide-react";
import { controlCalidadApi } from "./lib/apiControlCalidad";
import { generarPdfControlCalidadLocal } from "./lib/pdfControlCalidadLocal";

/* CONTROL_CALIDAD_ALINEADO_V6: coordenadas medidas en la plantilla 1224 x 1584 */
// CONTROL_CALIDAD_V7_LOCAL: borrador solo en el navegador de desarrollo.
const MAX_OBSERVACIONES = 240; // CONTROL_CALIDAD_V8_TEXTOS CONTROL_CALIDAD_V9_SINO_HORA
const ES_DESARROLLO_LOCAL = ["localhost", "127.0.0.1"].includes(window.location.hostname);
const error404 = (error) => /HTTP 404|404:/.test(String(error?.message || ""));
const claveBorrador = (id) => `cc_borrador_local_v7_${id}`;
const OPCIONES = [
  ["cumple", "Cumple"],
  ["no_cumple", "No cumple"],
  ["na", "N/A"],
];
const SECCIONES = [
  ["Interior", [
    ["pintura", "Pintura sin manchas de agua"],
    ["carroceria", "Carrocería sin tierra, polvo ni marcas"],
    ["cristales", "Cristales limpios y sin empañamiento"],
    ["llantas", "Llantas con brillo"],
    ["rines", "Rines limpios (sin lodo ni grasa)"],
  ]],
  ["Exterior", [
    ["tapetes", "Tapetes colocados y limpios"],
    ["tablero", "Tablero libre de polvo"],
    ["pantalla", "Pantalla y plásticos sin huellas"],
    ["asientos", "Asientos sin manchas evidentes"],
    ["cajuela", "Cajuela limpia"],
  ]],
  ["Accesorios / adicionales", [
    ["manuales", "Manuales de usuario"],
    ["accesorios", "Accesorios instalados solo si aplica"],
    ["porta_placas", "Porta placas"],
    ["llaves", "Juego de llaves"],
    ["calcomania", "Calcomanía"],
    ["combustible", "Nivel de combustible adecuado (1/4)"],
  ]],
];
const FILAS = [390, 435, 481, 527, 573, 636, 683, 726, 770, 816, 890, 936, 984, 1031, 1081, 1129];
const COL_PREP = [606, 701, 800];
const COL_EJEC = [912, 1007, 1102];
const TODOS_ITEMS = SECCIONES.flatMap(([, items]) => items);

function blankRespuestas() {
  return {};
}

function onlyAllowed(raw) {
  const out = {};
  const allowedKeys = new Set(TODOS_ITEMS.map(([k]) => k));
  const allowedVals = new Set(OPCIONES.map(([k]) => k));
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw)) {
    if (allowedKeys.has(k) && allowedVals.has(v)) out[k] = v;
  }
  return out;
}

function normalizePayload(data) {
  const respuestas = data?.respuestas && typeof data.respuestas === "object" ? data.respuestas : {};
  const legacyPrep = data?.respuestas_preparador || respuestas?.preparador || data?.respuestas || {};
  const legacyEjec = data?.respuestas_ejecutivo || respuestas?.ejecutivo || {};
  const firmas = respuestas?.firmas && typeof respuestas.firmas === "object" ? respuestas.firmas : {};
  return {
    preparador: onlyAllowed(legacyPrep),
    ejecutivo: onlyAllowed(legacyEjec),
    nombrePreparador: String(data?.nombre_preparador ?? firmas?.preparador ?? ""),
    nombreEjecutivo: String(data?.nombre_ejecutivo ?? firmas?.ejecutivo ?? ""),
    observaciones: String(data?.observaciones ?? "").slice(0, MAX_OBSERVACIONES),
    recibidoATiempo: data?.recibido_a_tiempo ?? null,
    horaRecepcion: String(data?.hora_recepcion ?? ""),
    evidencias: Array.isArray(data?.evidencias) ? data.evidencias : [],
  };
}

function formatFechaHora(value) {
  if (!value) return "";
  try {
    return new Date(value).toLocaleString("es-MX", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return String(value);
  }
}

function formatHora12(value) {
  if (!value) return "";
  const [hText = "0", mText = "00"] = String(value).split(":");
  let h = Number(hText);
  const m = String(mText).slice(0, 2);
  if (Number.isNaN(h)) return String(value);
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${String(h).padStart(2, "0")}:${m} ${ap}`;
}

function RadioPill({ checked, onChange, label, name }) {
  return (
    <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-semibold transition ${checked ? "border-blue-700 bg-blue-100 text-blue-900" : "border-slate-300 bg-white text-slate-600 hover:border-slate-400"}`}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      <span className={`inline-block h-3.5 w-3.5 rounded-full border ${checked ? "border-blue-700 ring-4 ring-blue-100" : "border-slate-400"}`} />
      {label}
    </label>
  );
}

// CONTROL_CALIDAD_V10_EVIDENCIAS: vista previa de archivos nuevos con revocación de URL.
function VistaPreviaArchivo({ archivo }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!archivo?.type?.startsWith("image/")) return undefined;
    const objectUrl = URL.createObjectURL(archivo);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [archivo]);
  if (url && archivo.type.startsWith("image/")) {
    return <img alt="Vista previa de evidencia" src={url} className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 object-cover" />;
  }
  return <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600">VIDEO</span>;
}

export default function ControlCalidadEntregaModal({ entrega, onClose }) {
  const id = entrega?.id;
  const [respuestasPrep, setRespuestasPrep] = useState(blankRespuestas());
  const [respuestasEjec, setRespuestasEjec] = useState(blankRespuestas());
  const [nombrePreparador, setNombrePreparador] = useState("");
  const [nombreEjecutivo, setNombreEjecutivo] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [recibidoATiempo, setRecibidoATiempo] = useState(null);
  const [horaRecepcion, setHoraRecepcion] = useState("");
  const [evidencias, setEvidencias] = useState([]);
  const [archivos, setArchivos] = useState([]);
  // Solo un panel abierto a la vez; null permite cerrar ambos.
  const [panelActivo, setPanelActivo] = useState("preparador");
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [modoBorradorLocal, setModoBorradorLocal] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const fechaEntrega = useMemo(() => formatFechaHora(entrega?.fecha_hora_entrega), [entrega?.fecha_hora_entrega]);
  const horaRecepcion12 = useMemo(() => formatHora12(horaRecepcion), [horaRecepcion]);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError("");
    setMensaje("");
    controlCalidadApi.get(id)
      .then((data) => {
        setModoBorradorLocal(false);
        if (!vigente) return;
        const parsed = normalizePayload(data);
        setRespuestasPrep(parsed.preparador);
        setRespuestasEjec(parsed.ejecutivo);
        setNombrePreparador(parsed.nombrePreparador);
        setNombreEjecutivo(parsed.nombreEjecutivo);
        setObservaciones(parsed.observaciones);
        setRecibidoATiempo(parsed.recibidoATiempo);
        setHoraRecepcion(parsed.horaRecepcion);
        setEvidencias(parsed.evidencias);
      })
      .catch((e) => {
        if (!vigente) return;
        if (ES_DESARROLLO_LOCAL && error404(e)) {
          setModoBorradorLocal(true);
          setError("");
          setMensaje("Modo de prueba: la API aún no está publicada. Puedes guardar un borrador en ESTE navegador y descargar un PDF de prueba. No se guarda en RYRCORP.");
          try {
            const raw = localStorage.getItem(claveBorrador(id));
            if (raw) {
              const parsed = normalizePayload(JSON.parse(raw));
              setRespuestasPrep(parsed.preparador);
              setRespuestasEjec(parsed.ejecutivo);
              setNombrePreparador(parsed.nombrePreparador);
              setNombreEjecutivo(parsed.nombreEjecutivo);
              setObservaciones(parsed.observaciones);
              setRecibidoATiempo(parsed.recibidoATiempo);
              setHoraRecepcion(parsed.horaRecepcion);
            }
          } catch (err) {
            setError("No se pudo recuperar el borrador local: " + (err?.message || "error"));
          }
        } else setError(e.message || "No se pudo cargar el control.");
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, [id]);

  const contestadasPrep = Object.keys(respuestasPrep).length;
  const contestadasEjec = Object.keys(respuestasEjec).length;
  const totalChecks = TODOS_ITEMS.length;

  const actualizarRespuesta = (rol, clave, valor) => {
    if (rol === "preparador") setRespuestasPrep((prev) => ({ ...prev, [clave]: valor }));
    else setRespuestasEjec((prev) => ({ ...prev, [clave]: valor }));
  };

  const guardar = async (descargarPdf = false) => {
    setGuardando(true);
    setError("");
    setMensaje("");
    try {
      if (modoBorradorLocal) {
        const datos = {
          respuestas_preparador: respuestasPrep,
          respuestas_ejecutivo: respuestasEjec,
          nombre_preparador: nombrePreparador,
          nombre_ejecutivo: nombreEjecutivo,
          observaciones,
          recibido_a_tiempo: recibidoATiempo,
          hora_recepcion: horaRecepcion || null,
        };
        // Solo en localhost: no se afirma ni simula guardado en el servidor.
        localStorage.setItem(claveBorrador(id), JSON.stringify(datos));
        setMensaje("Borrador guardado en este navegador (NO en el servidor de RYRCORP).");
        if (descargarPdf) await generarPdfControlCalidadLocal(entrega, datos);
        return;
      }
      const guardado = await controlCalidadApi.save(id, {
        respuestas_preparador: respuestasPrep,
        respuestas_ejecutivo: respuestasEjec,
        nombre_preparador: nombrePreparador,
        nombre_ejecutivo: nombreEjecutivo,
        observaciones,
        recibido_a_tiempo: recibidoATiempo,
        hora_recepcion: horaRecepcion || null,
      });
      const errores = [];
      for (const archivo of archivos) {
        try {
          await controlCalidadApi.upload(id, archivo);
        } catch (e) {
          errores.push(`${archivo.name}: ${e.message}`);
        }
      }
      const nuevo = await controlCalidadApi.get(id);
      const parsed = normalizePayload(nuevo);
      setRespuestasPrep(parsed.preparador);
      setRespuestasEjec(parsed.ejecutivo);
      setNombrePreparador(parsed.nombrePreparador);
      setNombreEjecutivo(parsed.nombreEjecutivo);
      setObservaciones(parsed.observaciones);
      setRecibidoATiempo(parsed.recibidoATiempo);
      setHoraRecepcion(parsed.horaRecepcion);
      setEvidencias(parsed.evidencias);
      setArchivos([]);
      if (errores.length) {
        setError(`Control guardado, pero fallaron algunos archivos: ${errores.join("; ")}`);
      } else {
        setMensaje("Control guardado correctamente.");
      }
      if (descargarPdf) {
        await controlCalidadApi.pdf(id);
      }
      return guardado;
    } catch (e) {
      setError(e.message || "No se pudo guardar el control.");
      throw e;
    } finally {
      setGuardando(false);
    }
  };

  // Capturas de cámara y archivos seleccionados entran en la misma lista (V11).
  const agregarEvidencias = (e) => {
    const nuevos = Array.from(e.target.files || []);
    e.target.value = "";
    if (!nuevos.length) return;
    const permitidos = new Set(["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime", "video/webm"]);
    const validos = nuevos.filter((archivo) => permitidos.has(archivo.type) && archivo.size > 0 && archivo.size <= 30 * 1024 * 1024);
    if (validos.length !== nuevos.length) {
      setError("Algunos archivos no se agregaron: solo JPG, PNG, WEBP, MP4, MOV o WEBM, de máximo 30 MB cada uno. Si tu cámara genera HEIC, cambia su formato a compatible o elige otro archivo.");
    } else {
      setError("");
    }
    setArchivos((prev) => {
      const combinados = [...prev];
      validos.forEach((archivo) => {
        if (!combinados.some((a) => a.name === archivo.name && a.size === archivo.size && a.lastModified === archivo.lastModified)) combinados.push(archivo);
      });
      const limite = Math.max(0, 12 - evidencias.length);
      if (combinados.length > limite) {
        setError("Máximo 12 evidencias por control, incluyendo las ya guardadas.");
      }
      return combinados.slice(0, limite);
    });
  };

  const borrar = async (evidenciaId) => {
    if (!window.confirm("¿Eliminar esta evidencia?")) return;
    try {
      await controlCalidadApi.remove(id, evidenciaId);
      setEvidencias((prev) => prev.filter((e) => e.id !== evidenciaId));
    } catch (e) {
      setError(e.message || "No se pudo eliminar la evidencia.");
    }
  };

  const descargarEvidencia = async (evidencia) => {
    try {
      await controlCalidadApi.download(id, evidencia);
    } catch (e) {
      setError(e.message || "No se pudo descargar la evidencia.");
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Control de calidad de entrega">
      <div className="flex max-h-[96vh] w-full max-w-[1560px] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start justify-between bg-[#131E5C] px-6 py-5 text-white">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-white/75">Entrega #{id}</p>
            <h2 className="text-lg font-black sm:text-2xl">Control de calidad | Preparación auto nuevo</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-xl p-2 text-white/90 transition hover:bg-white/10 hover:text-white">
            <X size={22} />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-6">
          {error ? <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
          {mensaje ? <div className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{mensaje}</div> : null}

          {cargando ? (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <Loader2 size={16} className="animate-spin" /> Cargando control de calidad...
            </div>
          ) : (
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(500px,1fr)_minmax(690px,1.14fr)]">
              <section className="min-w-0 rounded-2xl border border-slate-300 bg-slate-100 p-3 shadow-sm xl:sticky xl:top-0">
                <div className="mb-2 flex items-center justify-between gap-2 px-1">
                  <h3 className="text-sm font-black text-[#131E5C]">Formato original en vivo</h3>
                  <span className="text-[11px] text-slate-600">La hoja se llena automáticamente</span>
                </div>
                <div className="relative mx-auto w-full max-w-[612px] overflow-hidden rounded-lg border border-slate-300 bg-white shadow-md">
                  <img src="/control_calidad_auto_nuevo.png" alt="Plantilla original de control de calidad" className="block w-full" draggable={false} />

                  {[
                    [entrega?.cliente?.nombre, 222, 49, 472, 29],
                    [entrega?.modelo_version, 126, 88, 228, 30],
                    [entrega?.color, 462, 88, 226, 30],
                    [entrega?.vin, 145, 127, 542, 30],
                    [fechaEntrega, 359, 166, 329, 30],
                    [entrega?.asesor_ventas, 276, 205, 409, 30],
                  ].map(([valor, x, y, w, h], i) => (
                    <div
                      key={i}
                      title={String(valor || "")}
                      className="absolute flex items-center overflow-hidden whitespace-nowrap px-1 font-semibold text-[#152b50]"
                      style={{ left: `${(x / 1224) * 100}%`, top: `${(y / 1584) * 100}%`, width: `${(w / 1224) * 100}%`, height: `${(h / 1584) * 100}%`, fontSize: "clamp(5px, 0.67vw, 10px)" }}
                    >
                      {valor || ""}
                    </div>
                  ))}

                  {TODOS_ITEMS.map(([clave], idx) => {
                    const y = FILAS[idx];
                    return (
                      <div key={clave}>
                        {OPCIONES.map(([valor], j) => {
                          const x = COL_PREP[j];
                          const activo = respuestasPrep[clave] === valor;
                          return (
                            <button
                              type="button"
                              key={`prep-${clave}-${valor}`}
                              aria-label={`${clave} preparador ${valor}`}
                              onClick={() => actualizarRespuesta("preparador", clave, valor)}
                              className="absolute flex items-center justify-center rounded-full font-black text-white focus-visible:outline-2 focus-visible:outline-blue-700"
                              style={{ left: `${(x / 1224) * 100}%`, top: `${(y / 1584) * 100}%`, transform: "translate(-50%, -50%)", width: `${(34 / 1224) * 100}%`, height: `${(34 / 1584) * 100}%`, background: activo ? "#163e74" : "transparent", fontSize: "clamp(7px, 1vw, 12px)" }}
                            >
                              {activo ? "✓" : ""}
                            </button>
                          );
                        })}
                        {OPCIONES.map(([valor], j) => {
                          const x = COL_EJEC[j];
                          const activo = respuestasEjec[clave] === valor;
                          return (
                            <button
                              type="button"
                              key={`ejec-${clave}-${valor}`}
                              aria-label={`${clave} ejecutivo ${valor}`}
                              onClick={() => actualizarRespuesta("ejecutivo", clave, valor)}
                              className="absolute flex items-center justify-center rounded-full font-black text-white focus-visible:outline-2 focus-visible:outline-blue-700"
                              style={{ left: `${(x / 1224) * 100}%`, top: `${(y / 1584) * 100}%`, transform: "translate(-50%, -50%)", width: `${(34 / 1224) * 100}%`, height: `${(34 / 1584) * 100}%`, background: activo ? "#163e74" : "transparent", fontSize: "clamp(7px, 1vw, 12px)" }}
                            >
                              {activo ? "✓" : ""}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}

                  <div className="absolute overflow-hidden whitespace-pre-wrap break-words text-[#152b50]" style={{ left: "11%", top: "84.1%", width: "43.2%", height: "9.3%", fontSize: "clamp(6px,0.65vw,10px)", lineHeight: 1.20, overflowWrap: "anywhere", wordBreak: "break-word", display: "-webkit-box", WebkitLineClamp: 7, WebkitBoxOrient: "vertical" }}>
                    {observaciones}
                  </div>
                  {recibidoATiempo !== null ? (
                    <span className="absolute font-black text-[#152b50]" style={{ left: recibidoATiempo ? "74.10%" : "83.99%", top: "77.21%", transform: "translate(-50%, -50%)", fontSize: "clamp(9px,1vw,15px)" }}>
                      ✓
                    </span>
                  ) : null}
                  <span className="absolute whitespace-nowrap font-semibold text-[#152b50]" style={{ left: "86.2%", top: "78.65%", fontSize: "clamp(6px,.7vw,11px)" }}>{horaRecepcion12}</span>
                  <div className="absolute flex items-center justify-center overflow-hidden text-center font-semibold text-[#152b50]" style={{ left: "57.6%", top: "81.7%", width: "38.4%", height: "2.2%", fontSize: "clamp(6px,.7vw,11px)" }}>{nombrePreparador}</div>
                  <div className="absolute flex items-center justify-center overflow-hidden text-center font-semibold text-[#152b50]" style={{ left: "57.6%", top: "89%", width: "38.4%", height: "2.2%", fontSize: "clamp(6px,.7vw,11px)" }}>{nombreEjecutivo}</div>
                </div>
                <p className="mt-2 px-1 text-xs text-slate-600">Ahora están activos los checks del preparador y del ejecutivo. Las observaciones se limitan para que no se salgan de la hoja.</p>
              </section>

              <section className="min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-200 px-4 py-3">
                  <h3 className="text-sm font-black text-[#131E5C]">Check list de revisión</h3>
                  <p className="mt-1 text-xs text-slate-500">Abre o cierra las secciones de cada responsable. Las respuestas se conservan al cerrarlas.</p>
                </div>

                <div className="p-3 sm:p-4">
                  {/* Dos botones horizontales; solo un responsable desplegado a la vez. */}
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label="Responsable del control de calidad">
                    {[
                      { rol: "preparador", titulo: "Preparador", contestadas: contestadasPrep },
                      { rol: "ejecutivo", titulo: "Ejecutivo de ventas", contestadas: contestadasEjec },
                    ].map(({ rol, titulo, contestadas }) => {
                      const abierto = panelActivo === rol;
                      return (
                        <button
                          key={rol}
                          type="button"
                          aria-expanded={abierto}
                          aria-controls={`control-calidad-${rol}-${id}`}
                          onClick={() => setPanelActivo((actual) => actual === rol ? null : rol)}
                          className={`flex min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2 py-3 text-left transition sm:gap-2 sm:px-4 ${abierto ? "border-blue-600 bg-blue-50 text-blue-950 shadow-sm" : "border-slate-200 bg-slate-50 text-[#131E5C] hover:bg-slate-100"}`}
                        >
                          <span className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                            <ClipboardCheck size={17} className="hidden shrink-0 sm:block" />
                            <span className="text-xs font-black sm:text-sm">{titulo}</span>
                            <span className="shrink-0 rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-900 sm:px-2 sm:text-xs">{contestadas}/{totalChecks}</span>
                          </span>
                          <ChevronDown size={17} className={`shrink-0 transition-transform ${abierto ? "rotate-180" : ""}`} />
                        </button>
                      );
                    })}
                  </div>

                  {panelActivo && (
                    <div id={`control-calidad-${panelActivo}-${id}`} className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <div className="max-h-[43vh] overflow-y-auto">
                        {SECCIONES.map(([seccion, items]) => (
                          <div key={`${panelActivo}-${seccion}`} className="border-b border-slate-200 last:border-b-0">
                            <div className="bg-slate-50 px-4 py-2 text-xs font-black uppercase tracking-wide text-[#131E5C]">{seccion}</div>
                            {items.map(([clave, texto]) => (
                              <div key={`${panelActivo}-${clave}`} className="border-t border-slate-100 px-4 py-3">
                                <p className="mb-2 text-sm font-medium text-slate-800">{texto}</p>
                                <div className="flex flex-wrap gap-2">
                                  {OPCIONES.map(([valor, label]) => (
                                    <RadioPill
                                      key={`${panelActivo}-${clave}-${valor}`}
                                      name={`${panelActivo}_${clave}`}
                                      label={label}
                                      checked={(panelActivo === "preparador" ? respuestasPrep : respuestasEjec)[clave] === valor}
                                      onChange={() => actualizarRespuesta(panelActivo, clave, valor)}
                                    />
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="border-t border-slate-200 p-4">
                  {/* Los nombres permanecen visibles aun cuando las pestañas de checks esten cerradas. */}
                  <div className="mb-4 grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-bold text-[#131E5C]">Nombre del preparador
                      <input type="text" maxLength={120} value={nombrePreparador} onChange={(e) => setNombrePreparador(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none transition focus:border-blue-600" placeholder="Nombre que irá donde la firma del preparador" />
                    </label>
                    <label className="block text-sm font-bold text-[#131E5C]">Nombre del ejecutivo de ventas
                      <input type="text" maxLength={120} value={nombreEjecutivo} onChange={(e) => setNombreEjecutivo(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none transition focus:border-blue-600" placeholder="Nombre que irá donde la firma del ejecutivo" />
                    </label>
                  </div>
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div>
                      <p className="text-sm font-bold text-[#131E5C]">¿La unidad se recibió a tiempo?</p>
                      <div className="mt-2 flex flex-wrap gap-3">
                        {[ [true, "Sí"], [false, "No"] ].map(([valor, label]) => (
                          <label key={label} className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${recibidoATiempo === valor ? "border-blue-700 bg-blue-100 text-blue-900" : "border-slate-300 bg-white text-slate-600"}`}>
                            <input type="radio" name="recibido_a_tiempo" checked={recibidoATiempo === valor} onChange={() => setRecibidoATiempo(valor)} className="sr-only" />
                            <span className={`inline-block h-3.5 w-3.5 rounded-full border ${recibidoATiempo === valor ? "border-blue-700 ring-4 ring-blue-100" : "border-slate-400"}`} />
                            {label}
                          </label>
                        ))}
                      </div>
                    </div>
                    <label className="text-sm font-bold text-[#131E5C]">Hora de recepción (opcional)
                      <input type="time" value={horaRecepcion} onChange={(e) => setHoraRecepcion(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal text-slate-800 outline-none transition focus:border-blue-600" />
                    </label>
                  </div>

                  <label className="mt-4 block text-sm font-bold text-[#131E5C]">Observaciones
                    <textarea rows={5} maxLength={MAX_OBSERVACIONES} value={observaciones} onChange={(e) => setObservaciones(e.target.value.slice(0, MAX_OBSERVACIONES))} className="mt-1 block w-full resize-y rounded-xl border border-slate-300 px-3 py-3 text-sm font-normal text-slate-800 outline-none transition focus:border-blue-600" placeholder="Rayones, golpes, faltantes, accesorios, combustible..." />
                    <div className="mt-1 text-right text-xs text-slate-500">{observaciones.length}/{MAX_OBSERVACIONES} caracteres (límite del espacio disponible en la hoja)</div>
                  </label>

                  <section className="mt-4 rounded-2xl border border-slate-200 p-4">
                    <p className="text-sm font-bold text-[#131E5C]">Fotografías y videos (hasta 12 evidencias; 30 MB por archivo)</p>
                    {/* CONTROL_CALIDAD_V11_CAMARA: galería y cámara comparten vista previa y eliminación */}
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-blue-300 bg-blue-50 px-4 py-3 text-sm font-bold text-blue-900 hover:bg-blue-100">
                        <span aria-hidden="true" className="text-lg">＋</span>
                        Agregar fotos o videos
                        <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" multiple onChange={agregarEvidencias} />
                      </label>
                      <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-blue-300 bg-white px-4 py-3 text-sm font-bold text-blue-900 hover:bg-blue-50">
                        <span aria-hidden="true">📷</span>
                        Tomar foto
                        <input type="file" className="sr-only" accept="image/*" capture="environment" onChange={agregarEvidencias} />
                      </label>
                      <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-blue-300 bg-white px-4 py-3 text-sm font-bold text-blue-900 hover:bg-blue-50">
                        <span aria-hidden="true">🎥</span>
                        Grabar video
                        <input type="file" className="sr-only" accept="video/*" capture="environment" onChange={agregarEvidencias} />
                      </label>
                    </div>
                    <p className="mt-2 text-center text-xs text-slate-500">En celular, los botones de cámara pueden abrir la cámara trasera. El comportamiento depende del navegador.</p>
                    {archivos.length ? (
                      <>
                        <p className="mt-3 text-xs font-semibold text-slate-600">{archivos.length} archivo(s) pendiente(s) de subir al servidor al guardar.</p>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          {archivos.map((archivo, i) => (
                            <div key={`${archivo.name}-${archivo.lastModified}-${i}`} className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white p-2">
                              <VistaPreviaArchivo archivo={archivo} />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-semibold text-slate-800" title={archivo.name}>{archivo.name}</p>
                                <p className="text-[11px] text-slate-500">{(archivo.size / 1024 / 1024).toFixed(2)} MB</p>
                              </div>
                              <button type="button" title={`Quitar ${archivo.name}`} aria-label={`Quitar ${archivo.name}`} onClick={() => setArchivos((prev) => prev.filter((_, index) => index !== i))} className="rounded-lg border border-red-200 px-2 py-1 text-sm font-bold text-red-700 hover:bg-red-50">✕</button>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="mt-3 text-center text-xs text-slate-500">Sin archivos pendientes. Puedes agregarlos uno por uno o varios a la vez.</p>
                    )}
                    {modoBorradorLocal && <p className="mt-2 text-xs text-amber-700">En modo borrador local, los archivos no se suben ni se guardan en RYRCORP. El servidor deberá habilitarse para conservarlos.</p>}
                    <ul className="mt-3 space-y-2">
                      {evidencias.map((e) => (
                        <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          <span className="flex min-w-0 items-center gap-2"><Paperclip size={14} />{e.nombre}</span>
                          <span className="flex items-center gap-3">
                            <button type="button" className="font-bold text-blue-800" onClick={() => descargarEvidencia(e)}>Descargar</button>
                            <button type="button" className="text-red-700" title="Eliminar" onClick={() => borrar(e.id)}><Trash2 size={15} /></button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
              </section>
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-white px-4 py-4">
          <button type="button" disabled={cargando || guardando} onClick={() => guardar(true)} className="inline-flex items-center gap-2 rounded-xl border border-blue-300 px-4 py-2 text-sm font-bold text-blue-900 disabled:opacity-60">
            {guardando ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />} Guardar y descargar PDF
          </button>
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700">Cerrar</button>
          <button type="button" disabled={cargando || guardando} onClick={() => guardar(false)} className="inline-flex items-center gap-2 rounded-xl bg-[#131E5C] px-5 py-2 text-sm font-bold text-white disabled:opacity-60">
            {guardando ? <Loader2 size={16} className="animate-spin" /> : <ClipboardCheck size={16} />} Guardar control
          </button>
        </div>
      </div>
    </div>
  );
}
