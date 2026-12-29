import React, { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { Users, FileText, ClipboardList, Package, LayoutDashboard, Plus, X, Check, AlertTriangle, Search, Wallet, Clock, ShieldAlert, Wrench, ShoppingCart, Edit2, ArrowRight, Hammer, MapPin, Printer, MessageCircle, BarChart3, UserCog, Barcode, Coins, LineChart, Banknote, Settings, Headphones, Briefcase, Download, Share2, Mail, Lock, User, Eye, EyeOff, LogOut, Landmark, ArrowLeftRight, CreditCard, Camera, Trash2 } from "lucide-react";
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from "recharts";
import { useSupabaseState } from "./useSupabaseState";
import { TARJETAS_BANCO } from "./tarjetasBancos";
import { supabase } from "./supabaseClient";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";

const ITBIS = 0.18;
const BUSINESS = { nombre: "Ingeniería y Tecnología Henríquez", direccion: "Reparto Oquet, Santiago de los Caballeros, R.D.", telefono: "849-393-6337" };
const uid = () => crypto.randomUUID();
const money = (n) => "RD$ " + Number(n || 0).toLocaleString("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moneyUsd = (n, tasa) => "US$ " + (Number(n || 0) / tasa).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moneyShort = (n) => {
  const v = Number(n || 0);
  if (v >= 1000) return (v / 1000).toFixed(1) + "k";
  return v.toFixed(0);
};

function formatTelDO(tel) {
  if (!tel) return null;
  const digits = tel.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 10) return "1" + digits;
  if (digits.length === 11 && digits.startsWith("1")) return digits;
  return digits;
}

function enviarWhatsApp(telefono, mensaje) {
  const tel = formatTelDO(telefono);
  if (!tel) {
    alert("Este cliente no tiene un número de teléfono registrado.");
    return;
  }
  window.open(`https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}`, "_blank");
}

function pastDate(daysAgo) {
  const d = new Date("2026-08-19");
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

// Fecha en formato día/mes/año (la base de datos la guarda como año-mes-día)
function fmtFecha(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || "");
}
// Hora en formato de 12 horas: "17:30" -> "5:30 PM"
function fmtHora12(t) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ""));
  if (!m) return t || "";
  let h = parseInt(m[1], 10);
  const suf = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m[2]} ${suf}`;
}
// Selector de hora en formato 12 horas (hora, minutos y AM/PM). Guarda el valor como "HH:MM" en 24 horas.
function HoraAMPM({ value, onChange }) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(value || ""));
  const h24 = m ? parseInt(m[1], 10) : null;
  const min = m ? m[2] : "";
  const suf = h24 === null ? "" : h24 >= 12 ? "PM" : "AM";
  const h12 = h24 === null ? "" : String(h24 % 12 || 12);
  const emitir = (h, mi, sf) => {
    if (!h || !sf) { onChange(""); return; }
    let hh = parseInt(h, 10) % 12;
    if (sf === "PM") hh += 12;
    onChange(String(hh).padStart(2, "0") + ":" + (mi || "00"));
  };
  const minutos = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));
  const sel = { flex: 1, minWidth: 0 };
  return (
    <div style={{ display: "flex", gap: 6 }}>
      <select className="hw-input" style={sel} value={h12} onChange={(e) => emitir(e.target.value, min || "00", suf || "AM")}>
        <option value="">--</option>
        {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <select className="hw-input" style={sel} value={min} onChange={(e) => emitir(h12 || "12", e.target.value, suf || "AM")}>
        <option value="">--</option>
        {minutos.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
      <select className="hw-input" style={{ ...sel, fontWeight: 700 }} value={suf} onChange={(e) => emitir(h12 || "12", min || "00", e.target.value)}>
        <option value="">--</option>
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
}
// Convierte las fechas año-mes-día que aparezcan dentro de un texto a día/mes/año
const fmtTexto = (t) => String(t || "").replace(/(\d{4})-(\d{2})-(\d{2})/g, "$3/$2/$1");
function formatearFechaHora(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleString("es-DO", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}

function secuenciaCompacta(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function nombreUsuario(email) {
  if (!email) return "";
  if (email.toLowerCase() === "ingenieriaytecnologiahenriquez@gmail.com") return "Ing. Henríquez";
  const usuario = email.split("@")[0] || email;
  return usuario.charAt(0).toUpperCase() + usuario.slice(1);
}

const seedClientes = [
  { id: uid(), nombre: "Carlos Peña", negocio: "Gimnasio Fuerza Total", rnc: "1-31-45678-9", telefono: "829-555-0142", correo: "carlos@fuerzatotal.do", direccion: "Av. 27 de Febrero, Santiago", nota: "Cliente de instalación de cámaras + control de acceso." },
  { id: uid(), nombre: "Yolanda Reyes", negocio: "Clínica Dental Reyes", rnc: "1-30-98212-3", telefono: "849-555-8890", correo: "info@clinicareyes.do", direccion: "Los Jardines, Santiago", nota: "Interesada en sistema de citas a medida." },
  { id: uid(), nombre: "Julio Henríquez", negocio: "", rnc: "", telefono: "809-555-2231", correo: "", direccion: "Reparto Oquet, Santiago", nota: "" },
  { id: uid(), nombre: "Marisol Tejada", negocio: "Laboratorio Clínico Tejada", rnc: "1-29-77451-2", telefono: "829-555-3321", correo: "marisol@labtejada.do", direccion: "Bella Vista, Santiago", nota: "Sistema a medida para gestión de muestras." },
];

const seedProductos = [
  { id: uid(), nombre: "Cámara IP 4MP", categoria: "Cámaras", costo: 1800, precio: 2900, stock: 14, minimo: 5 },
  { id: uid(), nombre: "DVR 8 canales", categoria: "Cámaras", costo: 4200, precio: 6500, stock: 4, minimo: 3 },
  { id: uid(), nombre: "Control de acceso biométrico", categoria: "Acceso", costo: 5200, precio: 8200, stock: 6, minimo: 2 },
  { id: uid(), nombre: "Motor corredera 1/2 HP", categoria: "Motores", costo: 7800, precio: 11500, stock: 2, minimo: 3 },
  { id: uid(), nombre: "Kit cerco eléctrico 60m", categoria: "Cerco eléctrico", costo: 6100, precio: 9800, stock: 5, minimo: 2 },
  { id: uid(), nombre: "Panel solar 450W", categoria: "Solar", costo: 9500, precio: 14200, stock: 18, minimo: 6 },
  { id: uid(), nombre: "Inversor híbrido 5kW", categoria: "Solar", costo: 32000, precio: 46000, stock: 3, minimo: 2 },
];

const seedFacturas = [
  { id: uid(), ncf: "B0200000038", clienteId: null, clienteNombre: "Marisol Tejada", fecha: pastDate(6), items: [{ nombre: "Desarrollo software - módulo muestras", cantidad: 1, precio: 28000 }], metodo: "Transferencia", estado: "Pagada", abono: 0 },
  { id: uid(), ncf: "B0200000039", clienteId: null, clienteNombre: "Julio Henríquez", fecha: pastDate(5), items: [{ nombre: "Panel solar 450W", cantidad: 6, precio: 14200 }], metodo: "Transferencia", estado: "Pagada", abono: 0 },
  { id: uid(), ncf: "B0200000040", clienteId: null, clienteNombre: "Carlos Peña", fecha: pastDate(4), items: [{ nombre: "Control de acceso biométrico", cantidad: 2, precio: 8200 }], metodo: "Tarjeta", estado: "Pagada", abono: 0 },
  { id: uid(), ncf: "B0200000041", clienteId: null, clienteNombre: "Carlos Peña", fecha: pastDate(3), items: [{ nombre: "Cámara IP 4MP", cantidad: 4, precio: 2900 }], metodo: "Transferencia", estado: "Pagada", abono: 0 },
  { id: uid(), ncf: "B0200000042", clienteId: null, clienteNombre: "Yolanda Reyes", fecha: pastDate(2), items: [{ nombre: "Desarrollo software - módulo citas", cantidad: 1, precio: 35000 }], metodo: "Efectivo", estado: "Abonada", abono: 15000 },
  { id: uid(), ncf: "B0200000043", clienteId: null, clienteNombre: "Julio Henríquez", fecha: pastDate(1), items: [{ nombre: "Kit cerco eléctrico 60m", cantidad: 1, precio: 9800 }], metodo: "Efectivo", estado: "Pagada", abono: 0 },
  { id: uid(), ncf: "B0200000044", clienteId: null, clienteNombre: "Marisol Tejada", fecha: pastDate(0), items: [{ nombre: "Motor corredera 1/2 HP", cantidad: 1, precio: 11500 }], metodo: "Tarjeta", estado: "Pagada", abono: 0 },
];

const seedCotizaciones = [
  { id: uid(), numero: "COT-0198", clienteNombre: "Julio Henríquez", fecha: pastDate(1), items: [{ nombre: "Kit cerco eléctrico 60m", cantidad: 1, precio: 9800 }], estado: "Pendiente" },
  { id: uid(), numero: "COT-0199", clienteNombre: "Marisol Tejada", fecha: pastDate(0), items: [{ nombre: "Inversor híbrido 5kW", cantidad: 1, precio: 46000 }], estado: "Pendiente" },
];

const seedRecepciones = [
  { id: uid(), numero: "REC-0031", clienteNombre: "Carlos Peña", tipo: "DVR 8 canales", marcaModelo: "Hikvision DS-7208", serie: "HK220317", accesorios: "Fuente de poder, control remoto", falla: "No graba en 2 de los 8 canales", tecnico: "José Manuel", estado: "En diagnóstico", fecha: pastDate(1) },
  { id: uid(), numero: "REC-0032", clienteNombre: "Yolanda Reyes", tipo: "Laptop", marcaModelo: "Dell Latitude 5420", serie: "DL5420-991", accesorios: "Cargador", falla: "No enciende, posible falla de tarjeta madre", tecnico: "Ramón A.", estado: "Esperando repuesto", fecha: pastDate(3) },
];

const TIPOS_TRABAJO = ["Instalación de cámaras", "Instalación de control de acceso", "Instalación de motor/corredera", "Instalación de cerco eléctrico", "Instalación de paneles solares", "Desarrollo de software", "Soporte técnico"];
const ESTADOS_ORDEN = ["Agendada", "En proceso", "Esperando materiales", "Completada", "Facturada"];

const seedOrdenes = [
  { id: uid(), numero: "OT-0071", clienteNombre: "Marisol Tejada", tipo: "Instalación de paneles solares", direccion: "Bella Vista, Santiago", descripcion: "Instalación de 6 paneles + inversor híbrido en techo del laboratorio.", tecnico: "Ramón A.", estado: "En proceso", fecha: pastDate(2) },
  { id: uid(), numero: "OT-0072", clienteNombre: "Carlos Peña", tipo: "Instalación de control de acceso", direccion: "Av. 27 de Febrero, Santiago", descripcion: "Instalación de biométrico en entrada principal del gimnasio.", tecnico: "José Manuel", estado: "Agendada", fecha: pastDate(0) },
];

// El almacenamiento ahora vive en Supabase — ver useSupabaseState.js

const NAV_COLORES = { dashboard: "#FFB347", clientes: "#6EC1FF", facturacion: "#FF8A8A", cotizaciones: "#FFD166", agenda: "#5FD3F3", recepcion: "#B79CFF", ordenes: "#4FE3C1", inventario: "#9BE564", compras: "#E8A978", gastos: "#F18CFF", nomina: "#4FD8E8", reportes: "#7DB8FF", usuarios: "#C3CEE0", codigobarras: "#E6EAF0", abonos: "#D8D86A", graficas: "#FF9C86", caja: "#5EE0A0", bancos: "#A9A4FF", ajustes: "#BFC7D5", chatsoporte: "#FF8FC8" };

const NAV = [
  { id: "dashboard", label: "Inicio", icon: LayoutDashboard },
  { id: "clientes", label: "Clientes", icon: Users },
  { id: "facturacion", label: "Facturación", icon: FileText },
  { id: "cotizaciones", label: "Cotizaciones", icon: ClipboardList },
  { id: "agenda", label: "Agenda", icon: Clock },
  { id: "recepcion", label: "Recepción equipos", icon: Wrench },
  { id: "ordenes", label: "Órdenes de trabajo", icon: Hammer },
  { id: "inventario", label: "Inventario", icon: Package },
  { id: "compras", label: "Compras a suplidores", icon: ShoppingCart },
  { id: "gastos", label: "Gastos", icon: Wallet },
  { id: "nomina", label: "Nómina", icon: Briefcase },
  { id: "reportes", label: "Reportes", icon: BarChart3 },
  { id: "usuarios", label: "Usuarios", icon: UserCog },
  { id: "codigobarras", label: "Código de barras · Consulta", icon: Barcode },
  { id: "abonos", label: "Abonos", icon: Coins },
  { id: "graficas", label: "Gráficas", icon: LineChart },
  { id: "caja", label: "Caja", icon: Banknote },
  { id: "bancos", label: "Bancos", icon: Landmark },
  { id: "ajustes", label: "Ajustes", icon: Settings },
  { id: "chatsoporte", label: "Chat soporte", icon: Headphones },
];

// Pantalla simple para módulos que todavía no tienen funcionalidad real
function Proximamente({ titulo }) {
  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">{titulo}</div><div className="hw-sub">Este módulo está en construcción</div></div>
      </div>
      <div className="hw-panel" style={{ padding: "48px 24px", textAlign: "center", color: "var(--muted)" }}>
        <div style={{ fontSize: 15 }}>"{titulo}" estará disponible próximamente.</div>
        <div style={{ fontSize: 13, marginTop: 6 }}>Este acceso ya está listo en el menú — solo falta construir la funcionalidad.</div>
      </div>
    </div>
  );
}

function CodigoBarras({ productos }) {
  const [texto, setTexto] = useState("");
  const [resultado, setResultado] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [noEncontrado, setNoEncontrado] = useState(false);
  const [etiquetaProducto, setEtiquetaProducto] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  function buscar(e) {
    if (e.key !== "Enter") return;
    const q = texto.trim().toLowerCase();
    if (!q) return;
    const exacto = productos.find((p) => p.codigo?.toLowerCase() === q);
    const porNombre = !exacto ? productos.find((p) => p.nombre?.toLowerCase().includes(q)) : null;
    const encontrado = exacto || porNombre;
    if (encontrado) {
      setResultado(encontrado);
      setNoEncontrado(false);
      setHistorial((prev) => [encontrado, ...prev.filter((p) => p.id !== encontrado.id)].slice(0, 8));
    } else {
      setResultado(null);
      setNoEncontrado(true);
    }
    setTexto("");
  }

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Código de barras</div><div className="hw-sub">Escanea o escribe un código o nombre para consultar el producto</div></div>
      </div>

      <div className="hw-panel" style={{ padding: 20, marginBottom: 16 }}>
        <input ref={inputRef} className="hw-input" style={{ fontSize: 17, padding: "13px 16px" }} placeholder="Escanea aquí con el lector, o escribe y presiona Enter..." value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={buscar} />
      </div>

      {noEncontrado && (
        <div className="hw-panel" style={{ padding: 20, textAlign: "center", color: "var(--red)", marginBottom: 16 }}>
          No se encontró ningún producto con ese código o nombre.
        </div>
      )}

      {resultado && (
        <div className="hw-panel" style={{ padding: 24, marginBottom: 16 }}>
          <div style={{ fontSize: 21, fontWeight: 700 }}>{resultado.nombre}</div>
          <div style={{ color: "var(--muted)", fontFamily: "'IBM Plex Mono',monospace", marginBottom: 14 }}>{resultado.codigo || "Sin código asignado"}</div>
          <div className="hw-grid">
            <div className="hw-card"><div className="hw-kpi-label">Categoría</div><div className="hw-kpi-value" style={{ fontSize: 16 }}>{resultado.categoria || "—"}</div></div>
            <div className="hw-card"><div className="hw-kpi-label">Precio</div><div className="hw-kpi-value">{money(resultado.precio)}</div></div>
            <div className="hw-card"><div className="hw-kpi-label">Costo</div><div className="hw-kpi-value">{money(resultado.costo)}</div></div>
            <div className="hw-card"><div className="hw-kpi-label">Stock</div><div className="hw-kpi-value" style={{ color: resultado.stock <= resultado.minimo ? "var(--red)" : undefined }}>{resultado.stock}</div></div>
          </div>
          <button className="hw-btn ghost small" style={{ marginTop: 14 }} onClick={() => setEtiquetaProducto(resultado)}><Printer size={13} /> Imprimir etiqueta (Zebra)</button>
        </div>
      )}

      <EtiquetaPreview producto={etiquetaProducto} onClose={() => setEtiquetaProducto(null)} />

      {historial.length > 0 && (
        <div className="hw-panel">
          <div style={{ padding: "14px 16px", fontWeight: 600 }}>Consultados recientemente</div>
          <table className="hw-table hw-t-scanhist">
            <thead><tr><th>Producto</th><th>Código</th><th>Precio</th><th>Stock</th></tr></thead>
            <tbody>
              {historial.map((p) => (
                <tr key={p.id} style={{ cursor: "pointer" }} onClick={() => setResultado(p)}>
                  <td>{p.nombre}</td><td className="hw-mono">{p.codigo || "—"}</td><td>{money(p.precio)}</td><td>{p.stock}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ChatSoporte({ negocio }) {
  const [mensaje, setMensaje] = useState("");

  function enviar() {
    const texto = mensaje.trim() || "Hola, tengo una consulta sobre el sistema de facturación.";
    enviarWhatsApp("849-393-6337", texto);
  }

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Chat soporte</div><div className="hw-sub">¿Tienes algún problema usando el sistema? Escríbenos directo por WhatsApp</div></div>
      </div>
      <div className="hw-panel" style={{ padding: 24, maxWidth: 420 }}>
        <div style={{ fontWeight: 700, fontSize: 17 }}>{negocio.nombre}</div>
        <div style={{ color: "var(--muted)", marginBottom: 14 }}>Ing. Henríquez · 849-393-6337</div>
        <FieldRow label="Cuéntanos qué pasó (opcional)">
          <textarea className="hw-input" rows={3} value={mensaje} onChange={(e) => setMensaje(e.target.value)} placeholder="Ej. no me deja guardar una factura..." style={{ resize: "vertical" }} />
        </FieldRow>
        <button className="hw-btn soft-green" style={{ width: "100%", justifyContent: "center", marginTop: 10 }} onClick={enviar}><MessageCircle size={15} /> Escribir por WhatsApp</button>
      </div>
    </div>
  );
}

// Gastos personales: lo que el dueño paga de su bolsillo y se descuenta de su sueldo (no afecta la ganancia del negocio)
const CATEGORIAS_PERSONALES = ["Almuerzo", "Desayuno", "Cena", "Placeres", "Colegio Jefferson H.", "Escolares Jefferson", "Niño Jesús Jefferson", "Otros Jefferson"];
// El tipo depende solo de la categoría: si algún día cambia la lista de arriba, cambia también en todos los gastos anteriores
const esGastoPersonal = (g) => CATEGORIAS_PERSONALES.includes(g.categoria);
function agruparPorCategoria(lista) {
  const m = {};
  lista.forEach((g) => { const c = g.categoria || "Otro"; if (!m[c]) m[c] = { categoria: c, total: 0, cantidad: 0 }; m[c].total += Number(g.monto) || 0; m[c].cantidad += 1; });
  return Object.values(m).sort((a, b) => b.total - a.total);
}
// Fecha local en formato aaaa-mm-dd
function fechaLocalISO(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
// Rangos rápidos para los reportes: semana, quincena y mes (actual o anterior)
function rangoRapido(tipo) {
  const h = new Date();
  const y = h.getFullYear(), m = h.getMonth(), dia = h.getDate();
  if (tipo === "semana" || tipo === "semanaPasada") {
    const lunes = new Date(y, m, dia - ((h.getDay() + 6) % 7) - (tipo === "semanaPasada" ? 7 : 0));
    const domingo = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + 6);
    return [fechaLocalISO(lunes), fechaLocalISO(domingo)];
  }
  if (tipo === "quincena" || tipo === "quincenaAnterior") {
    let ini, fin;
    const primera = dia <= 15;
    if (tipo === "quincena") {
      ini = primera ? new Date(y, m, 1) : new Date(y, m, 16);
      fin = primera ? new Date(y, m, 15) : new Date(y, m + 1, 0);
    } else if (primera) { ini = new Date(y, m - 1, 16); fin = new Date(y, m, 0); }
    else { ini = new Date(y, m, 1); fin = new Date(y, m, 15); }
    return [fechaLocalISO(ini), fechaLocalISO(fin)];
  }
  if (tipo === "mes") return [fechaLocalISO(new Date(y, m, 1)), fechaLocalISO(new Date(y, m + 1, 0))];
  if (tipo === "mesPasado") return [fechaLocalISO(new Date(y, m - 1, 1)), fechaLocalISO(new Date(y, m, 0))];
  return [fechaLocalISO(new Date(Date.now() - 30 * 86400000)), fechaLocalISO(h)];
}
// Cada período tiene su propio color: azul = semana, verde = quincena, naranja = mes, gris = últimos 30 días.
// El período actual va en el tono vivo y el anterior en un tono distinto de la misma familia.
const RANGOS_REPORTE = [
  ["semana", "Esta semana", "#1E88E5"], ["semanaPasada", "Semana pasada", "#5E6AD2"],
  ["quincena", "Esta quincena", "#2E9E5B"], ["quincenaAnterior", "Quincena anterior", "#0E8A7D"],
  ["mes", "Este mes", "#F08A24"], ["mesPasado", "Mes pasado", "#C4622D"],
  ["30dias", "Últimos 30 días", "#546E7A"],
];

function generarReporteGananciaPDF(r, negocio) {
  const pdf = new jsPDF({ unit: "mm", format: "letter" });
  const W = 216, M = 14;
  let y = 18;
  const nuevaPag = (h = 8) => { if (y + h > 265) { pdf.addPage(); y = 18; } };
  const linea = (txt, val, opts = {}) => {
    nuevaPag(7);
    pdf.setFont("helvetica", opts.bold ? "bold" : "normal"); pdf.setFontSize(opts.size || 10);
    pdf.setTextColor(...(opts.color || [16, 24, 39]));
    pdf.text(String(txt), M + (opts.indent || 0), y);
    if (val !== undefined) pdf.text(String(val), W - M, y, { align: "right" });
    y += opts.alto || 6;
  };
  const tit = (txt) => { nuevaPag(14); y += 3; pdf.setFillColor(61, 94, 140); pdf.rect(M, y - 5, W - 2 * M, 7, "F"); pdf.setFont("helvetica", "bold"); pdf.setFontSize(9.5); pdf.setTextColor(255, 255, 255); pdf.text(txt.toUpperCase(), M + 2, y); y += 7; };
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(15); pdf.setTextColor(16, 24, 39);
  pdf.text((negocio?.nombre || "Reporte").toUpperCase(), M, y); y += 7;
  pdf.setFontSize(12); pdf.text("REPORTE DE INVERSIÓN Y GANANCIA", M, y); y += 6;
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(10); pdf.setTextColor(90, 96, 108);
  pdf.text(`Período: ${fmtFecha(r.desde)} al ${fmtFecha(r.hasta)}`, M, y); y += 4;
  tit("Resumen");
  linea("Ventas (sin ITBIS)", money(r.ventas));
  linea("Costo de lo vendido", "- " + money(r.costoVendido));
  linea("Ganancia bruta", money(r.gananciaBruta), { bold: true });
  linea("Gastos de la empresa", "- " + money(r.gastos));
  linea("Nómina (total ganado)", "- " + money(r.nomina));
  linea("Ganancia neta", money(r.gananciaNeta), { bold: true, size: 12, color: r.gananciaNeta < 0 ? [198, 40, 40] : [27, 120, 70], alto: 8 });
  y += 2;
  linea("Inversión en compras a suplidores (informativo)", money(r.inversion), { color: [90, 96, 108] });
  linea("Gastos personales (a descontar de tu sueldo, aparte)", money(r.gastosPersonal), { color: [90, 96, 108] });
  const lista = (titulo, filas, cols) => {
    if (!filas.length) return;
    tit(titulo);
    filas.forEach((f) => { nuevaPag(6); pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(16, 24, 39); pdf.text(cols[0](f), M + 1, y); pdf.text(String(cols[1](f)).slice(0, 52), M + 28, y); pdf.text(cols[2](f), W - M, y, { align: "right" }); y += 5.2; });
  };
  const porCat = (titulo, arr, total) => {
    if (!arr?.length) return;
    tit(titulo);
    arr.forEach((c) => {
      nuevaPag(6); pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(16, 24, 39);
      pdf.text(`${c.categoria} (${c.cantidad})`, M + 1, y);
      pdf.text(`${(total > 0 ? (c.total / total) * 100 : 0).toFixed(1)}%`, W - M - 40, y, { align: "right" });
      pdf.text(money(c.total), W - M, y, { align: "right" }); y += 5.2;
    });
  };
  porCat("Gastos de la empresa por categoría", r.gastosPorCategoria, r.gastos);
  porCat("Gastos personales por categoría", r.personalPorCategoria, r.gastosPersonal);
  lista("Compras a suplidores", r.listaCompras, [(f) => fmtFecha(f.fecha), (f) => f.suplidor || "", (f) => money(f.total)]);
  lista("Gastos de la empresa", r.listaGastosEmp, [(f) => fmtFecha(f.fecha), (f) => f.concepto || "", (f) => money(f.monto)]);
  lista("Gastos personales", r.listaGastosPers, [(f) => fmtFecha(f.fecha), (f) => f.concepto || "", (f) => money(f.monto)]);
  lista("Nómina pagada", r.listaNomina, [(f) => fmtFecha(f.fecha), (f) => f.empleadoNombre || "", (f) => money(f.totalGanado)]);
  pdf.save(`reporte-ganancia-${r.desde}-a-${r.hasta}.pdf`);
}

function Reportes({ facturas, abonosPagos, productos = [], compras = [], gastos = [], pagosNomina = [], negocio }) {
  const [desde, setDesde] = useState(() => rangoRapido("semana")[0]);
  const [hasta, setHasta] = useState(() => rangoRapido("semana")[1]);
  const [rangoActivo, setRangoActivo] = useState("semana");
  function elegirRango(t) { const [a, b] = rangoRapido(t); setDesde(a); setHasta(b); setRangoActivo(t); }

  const enRango = useMemo(
    () => facturas.filter((f) => f.estado !== "Anulada" && f.fecha >= desde && f.fecha <= hasta),
    [facturas, desde, hasta]
  );

  const totalFacturado = enRango.reduce((s, f) => s + calcTotal(f.items, f.aplicaItbis).total, 0);
  const cantFacturas = enRango.length;
  const promedio = cantFacturas ? totalFacturado / cantFacturas : 0;

  // Ganancia estimada: compara lo vendido contra el costo ACTUAL de cada producto
  // (el que se actualiza solo cuando registras una compra a suplidor). Si el costo
  // de un producto cambió después de la venta, esto usa el costo más reciente, no
  // el de ese momento exacto — es un estimado, no una contabilidad exacta.
  const costoPorNombre = useMemo(() => {
    const m = {};
    productos.forEach((p) => { m[p.nombre] = Number(p.costo) || 0; });
    return m;
  }, [productos]);

  const gananciaEstimada = useMemo(() => {
    return enRango.reduce((s, f) => {
      const gananciaFactura = (f.items || []).reduce((s2, it) => {
        const costo = costoPorNombre[it.nombre] ?? 0;
        return s2 + (Number(it.precio) - costo) * Number(it.cantidad);
      }, 0);
      return s + gananciaFactura;
    }, 0);
  }, [enRango, costoPorNombre]);

  // Inversión y ganancia del período
  const enRangoFecha = (arr) => arr.filter((x) => x.fecha && x.fecha >= desde && x.fecha <= hasta);
  const listaCompras = useMemo(() => enRangoFecha(compras).sort((a, b) => a.fecha.localeCompare(b.fecha)), [compras, desde, hasta]);
  const listaGastos = useMemo(() => enRangoFecha(gastos).sort((a, b) => a.fecha.localeCompare(b.fecha)), [gastos, desde, hasta]);
  const listaNomina = useMemo(() => enRangoFecha(pagosNomina).sort((a, b) => a.fecha.localeCompare(b.fecha)), [pagosNomina, desde, hasta]);
  const ventasSinItbis = enRango.reduce((s, f) => s + calcTotal(f.items, f.aplicaItbis).sub, 0);
  const costoVendido = enRango.reduce((s, f) => s + (f.items || []).reduce((s2, it) => s2 + (costoPorNombre[it.nombre] ?? 0) * Number(it.cantidad), 0), 0);
  const gananciaBruta = ventasSinItbis - costoVendido;
  const listaGastosEmp = useMemo(() => listaGastos.filter((g) => !esGastoPersonal(g)), [listaGastos]);
  const listaGastosPers = useMemo(() => listaGastos.filter((g) => esGastoPersonal(g)), [listaGastos]);
  const totalGastos = listaGastosEmp.reduce((s, g) => s + (Number(g.monto) || 0), 0);
  const totalPersonal = listaGastosPers.reduce((s, g) => s + (Number(g.monto) || 0), 0);
  const totalNomina = listaNomina.reduce((s, p) => s + (Number(p.totalGanado) || 0), 0);
  const gananciaNeta = gananciaBruta - totalGastos - totalNomina;
  const gastosPorCategoria = useMemo(() => agruparPorCategoria(listaGastosEmp), [listaGastosEmp]);
  const personalPorCategoria = useMemo(() => agruparPorCategoria(listaGastosPers), [listaGastosPers]);
  const inversion = listaCompras.reduce((s, c) => s + (Number(c.total) || 0), 0);

  const totalCobrado = enRango.reduce((s, f) => {
    const total = calcTotal(f.items, f.aplicaItbis).total;
    if (f.estado === "Pendiente" || f.estado === "Abonada") {
      const pagado = abonosPagos.filter((a) => a.facturaId === f.id).reduce((s2, a) => s2 + Number(a.monto), 0);
      return s + Math.min(pagado, total);
    }
    return s + total;
  }, 0);

  const topClientes = useMemo(() => {
    const porCliente = {};
    enRango.forEach((f) => {
      const t = calcTotal(f.items, f.aplicaItbis).total;
      porCliente[f.clienteNombre] = (porCliente[f.clienteNombre] || 0) + t;
    });
    return Object.entries(porCliente).map(([nombre, total]) => ({ nombre, total })).sort((a, b) => b.total - a.total).slice(0, 5);
  }, [enRango]);

  const pendientesCobro = useMemo(() => {
    return facturas.filter((f) => f.estado === "Pendiente" || f.estado === "Abonada").map((f) => {
      const total = calcTotal(f.items, f.aplicaItbis).total;
      const pagado = abonosPagos.filter((a) => a.facturaId === f.id).reduce((s, a) => s + Number(a.monto), 0);
      return { ...f, total, pagado, pendiente: total - pagado };
    }).filter((f) => f.pendiente > 0.009).sort((a, b) => b.pendiente - a.pendiente);
  }, [facturas, abonosPagos]);

  return (
    <div>
      <div className="hw-panel" style={{ padding: 16, marginBottom: 16 }}>
        <div style={{ marginBottom: 14, paddingBottom: 12, borderBottom: "1px solid var(--line)" }}>
          <div className="hw-title">Reportes</div>
          <div className="hw-sub">Resumen de ventas, clientes y cobros pendientes</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          {RANGOS_REPORTE.map(([k, t, color]) => {
            const activo = rangoActivo === k;
            return (
              <button key={k} className="hw-btn small" onClick={() => elegirRango(k)}
                style={{ background: color, color: "#fff", border: "2px solid " + (activo ? "#0B1220" : color), boxShadow: activo ? "0 0 0 3px " + color + "44" : "none", fontWeight: activo ? 800 : 600 }}>
                {activo ? <Check size={13} /> : null} {t}
              </button>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
          <FieldRow label="Desde"><input className="hw-input" type="date" value={desde} onChange={(e) => { setDesde(e.target.value); setRangoActivo("personalizado"); }} /></FieldRow>
          <FieldRow label="Hasta"><input className="hw-input" type="date" value={hasta} onChange={(e) => { setHasta(e.target.value); setRangoActivo("personalizado"); }} /></FieldRow>
        </div>
      </div>

      <div className="hw-panel" style={{ marginBottom: 16, padding: 0 }}>
        <div style={{ padding: "14px 16px", fontWeight: 700, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span>Inversión y ganancia · {fmtFecha(desde)} al {fmtFecha(hasta)}</span>
          <button className="hw-btn small ghost" onClick={() => generarReporteGananciaPDF({ desde, hasta, ventas: ventasSinItbis, costoVendido, gananciaBruta, gastos: totalGastos, gastosPersonal: totalPersonal, nomina: totalNomina, gananciaNeta, inversion, listaCompras, listaGastosEmp, listaGastosPers, listaNomina, gastosPorCategoria, personalPorCategoria }, negocio)}><FileText size={13} /> Descargar PDF</button>
        </div>
        {[
          ["Ventas (sin ITBIS)", money(ventasSinItbis), false],
          ["Costo de lo vendido", "- " + money(costoVendido), false],
          ["Ganancia bruta", money(gananciaBruta), true],
          ["Gastos de la empresa", "- " + money(totalGastos), false],
          ["Nómina (total ganado)", "- " + money(totalNomina), false],
        ].map(([t, v, fuerte]) => (
          <div key={t} style={{ display: "flex", justifyContent: "space-between", padding: "9px 16px", borderTop: "1px solid var(--line)", fontWeight: fuerte ? 700 : 400 }}><span>{t}</span><span>{v}</span></div>
        ))}
        <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 16px", borderTop: "2px solid var(--accent)", background: "var(--accent-soft)", fontWeight: 800, fontSize: 16 }}>
          <span>Ganancia neta</span><span style={{ color: gananciaNeta < 0 ? "#C62828" : "var(--green)" }}>{money(gananciaNeta)}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "9px 16px", borderTop: "1px solid var(--line)", color: "var(--muted)" }}><span>Inversión en compras a suplidores (informativo)</span><span>{money(inversion)}</span></div>
        <div style={{ padding: "8px 16px 12px", fontSize: 11.5, color: "var(--muted)" }}>
          La inversión es lo que compró en el período; el costo de lo vendido es lo que costó lo que vendió. Por eso son cifras distintas. El costo usa el costo actual de cada producto, así que es un estimado.
        </div>
        <div style={{ borderTop: "1px solid var(--line)", padding: "12px 16px" }}>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>¿En qué se fue el dinero de los gastos de la empresa?</div>
          {gastosPorCategoria.length === 0 && <div style={{ color: "var(--muted)", fontSize: 13 }}>Sin gastos de la empresa en este período.</div>}
          {gastosPorCategoria.map((c) => {
            const pct = totalGastos > 0 ? (c.total / totalGastos) * 100 : 0;
            return (
              <div key={c.categoria} style={{ marginBottom: 9 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13 }}>
                  <span>{c.categoria} <span style={{ color: "var(--muted)" }}>({c.cantidad})</span></span>
                  <span><b>{money(c.total)}</b> · {pct.toFixed(1)}%</span>
                </div>
                <div style={{ height: 7, borderRadius: 4, background: "var(--accent-soft)", marginTop: 3 }}>
                  <div style={{ width: pct + "%", height: "100%", borderRadius: 4, background: "var(--accent)" }} />
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ borderTop: "2px solid #8E6BBF", padding: "12px 16px", background: "#F6F1FC" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontWeight: 800, marginBottom: 2 }}>
            <span>Gastos personales (a descontar de tu sueldo)</span><span>{money(totalPersonal)}</span>
          </div>
          <div style={{ fontSize: 11.5, color: "var(--muted)", marginBottom: 8 }}>No se restan de la ganancia del negocio.</div>
          {personalPorCategoria.length === 0 && <div style={{ color: "var(--muted)", fontSize: 13 }}>Sin gastos personales en este período.</div>}
          {personalPorCategoria.map((c) => {
            const pct = totalPersonal > 0 ? (c.total / totalPersonal) * 100 : 0;
            return (
              <div key={c.categoria} style={{ marginBottom: 9 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13 }}>
                  <span>{c.categoria} <span style={{ color: "var(--muted)" }}>({c.cantidad})</span></span>
                  <span><b>{money(c.total)}</b> · {pct.toFixed(1)}%</span>
                </div>
                <div style={{ height: 7, borderRadius: 4, background: "#E3D6F3", marginTop: 3 }}>
                  <div style={{ width: pct + "%", height: "100%", borderRadius: 4, background: "#8E6BBF" }} />
                </div>
              </div>
            );
          })}
        </div>
        {[
          ["Compras a suplidores", listaCompras, (c) => c.suplidor, (c) => c.total],
          ["Gastos de la empresa", listaGastosEmp, (g) => g.concepto, (g) => g.monto],
          ["Gastos personales", listaGastosPers, (g) => g.concepto, (g) => g.monto],
          ["Nómina pagada", listaNomina, (p) => p.empleadoNombre, (p) => p.totalGanado],
        ].map(([titulo, lista, nombre, monto]) => (
          <details key={titulo} style={{ borderTop: "1px solid var(--line)" }}>
            <summary style={{ padding: "10px 16px", cursor: "pointer", fontWeight: 600 }}>{titulo} ({lista.length})</summary>
            <div style={{ padding: "0 16px 10px" }}>
              {lista.length === 0 && <div style={{ color: "var(--muted)", fontSize: 13 }}>Sin movimientos en este período.</div>}
              {lista.map((x, i) => (
                <div key={x.id || i} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "5px 0", fontSize: 13, borderBottom: "1px dashed var(--line)" }}>
                  <span style={{ minWidth: 86 }}>{fmtFecha(x.fecha)}</span><span style={{ flex: 1 }}>{nombre(x)}</span><span>{money(monto(x))}</span>
                </div>
              ))}
            </div>
          </details>
        ))}
      </div>

      <div className="hw-grid" style={{ marginBottom: 16 }}>
        <div className="hw-card">
          <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--accent-soft)" }}><FileText size={17} color="var(--accent2)" /></div></div>
          <div className="hw-kpi-label">Facturas en el período</div>
          <div className="hw-kpi-value">{cantFacturas}</div>
        </div>
        <div className="hw-card">
          <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--green-soft)" }}><Wallet size={17} color="var(--green)" /></div></div>
          <div className="hw-kpi-label">Total facturado</div>
          <div className="hw-kpi-value" style={{ color: "var(--green)" }}>{money(totalFacturado)}</div>
        </div>
        <div className="hw-card">
          <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--blue-soft)" }}><Coins size={17} color="var(--blue)" /></div></div>
          <div className="hw-kpi-label">Total cobrado</div>
          <div className="hw-kpi-value">{money(totalCobrado)}</div>
        </div>
        <div className="hw-card">
          <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--red-soft)" }}><BarChart3 size={17} color="var(--red)" /></div></div>
          <div className="hw-kpi-label">Promedio por factura</div>
          <div className="hw-kpi-value">{money(promedio)}</div>
        </div>
        <div className="hw-card">
          <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--green-soft)" }}><Coins size={17} color="var(--green)" /></div></div>
          <div className="hw-kpi-label">Ganancia estimada</div>
          <div className="hw-kpi-value" style={{ color: "var(--green)" }}>{money(gananciaEstimada)}</div>
        </div>
      </div>
      <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: -8, marginBottom: 16 }}>
        La "Ganancia estimada" compara lo vendido contra el costo actual de cada producto en Inventario (el que se actualiza solo al registrar una compra a suplidor). Es un estimado — si el costo de un producto cambió después de venderlo, usa el costo más reciente.
      </div>

      <div className="hw-panel" style={{ marginBottom: 16 }}>
        <div style={{ padding: "14px 16px", fontWeight: 600 }}>Top clientes del período</div>
        <table className="hw-table hw-t-topclientes">
          <thead><tr><th>Cliente</th><th>Total comprado</th></tr></thead>
          <tbody>
            {topClientes.map((c, i) => (<tr key={i}><td>{c.nombre}</td><td>{money(c.total)}</td></tr>))}
            {topClientes.length === 0 && <tr><td colSpan={2} className="hw-empty">Sin facturas en este período</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="hw-panel">
        <div style={{ padding: "14px 16px", fontWeight: 600 }}>Facturas pendientes de cobro (todas, no solo el período)</div>
        <table className="hw-table hw-t-abonospend">
          <thead><tr><th>NCF</th><th>Cliente</th><th>Total</th><th>Pagado</th><th>Pendiente</th></tr></thead>
          <tbody>
            {pendientesCobro.map((f) => (
              <tr key={f.id}>
                <td className="hw-mono">{f.ncf}</td><td>{f.clienteNombre}</td><td>{money(f.total)}</td><td>{money(f.pagado)}</td>
                <td style={{ fontWeight: 600, color: "var(--red)" }}>{money(f.pendiente)}</td>
              </tr>
            ))}
            {pendientesCobro.length === 0 && <tr><td colSpan={5} className="hw-empty">No hay facturas pendientes de cobro</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Graficas({ facturas, cotizaciones, productos }) {
  const trendData = useMemo(() => {
    const byDate = {};
    facturas.filter((f) => f.estado !== "Anulada").forEach((f) => {
      const t = calcTotal(f.items, f.aplicaItbis).total;
      byDate[f.fecha] = (byDate[f.fecha] || 0) + t;
    });
    return Object.entries(byDate).sort(([a], [b]) => a.localeCompare(b)).map(([fecha, total]) => ({
      fecha: fecha.slice(5).split("-").reverse().join("/"), total,
    }));
  }, [facturas]);

  const catData = useMemo(() => {
    const byCat = {};
    facturas.filter((f) => f.estado !== "Anulada").forEach((f) => f.items.forEach((it) => {
      const cat = categoriaDe(it.nombre, productos);
      byCat[cat] = (byCat[cat] || 0) + it.cantidad * it.precio;
    }));
    return Object.entries(byCat).map(([categoria, total]) => ({ categoria, total })).sort((a, b) => b.total - a.total);
  }, [facturas, productos]);

  const topProductos = useMemo(() => {
    const byNombre = {};
    facturas.filter((f) => f.estado !== "Anulada").forEach((f) => f.items.forEach((it) => {
      byNombre[it.nombre] = (byNombre[it.nombre] || 0) + it.cantidad;
    }));
    return Object.entries(byNombre).map(([nombre, cantidad]) => ({ nombre, cantidad })).sort((a, b) => b.cantidad - a.cantidad).slice(0, 5);
  }, [facturas]);

  const cotizData = useMemo(() => {
    const conteo = { Pendiente: 0, Aprobada: 0, Rechazada: 0 };
    cotizaciones.forEach((c) => { conteo[c.estado] = (conteo[c.estado] || 0) + 1; });
    return Object.entries(conteo).map(([estado, cantidad]) => ({ estado, cantidad }));
  }, [cotizaciones]);

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Gráficas</div><div className="hw-sub">Ventas, categorías y cotizaciones de un vistazo</div></div>
      </div>

      <div className="hw-panel" style={{ marginBottom: 16 }}>
        <div className="hw-panel-head"><div className="hw-panel-title">Ingresos por día</div></div>
        <div style={{ padding: "14px 10px 4px" }}>
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={trendData} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="hwGradG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#E0791C" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#E0791C" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#EDEEF2" />
              <XAxis dataKey="fecha" tickFormatter={(v) => String(v).length >= 10 ? fmtFecha(v).slice(0, 5) : v} tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} tickFormatter={moneyShort} width={44} />
              <Tooltip formatter={(v) => money(v)} contentStyle={{ borderRadius: 10, border: "1px solid #E7E9EF", fontSize: 12 }} />
              <Area type="monotone" dataKey="total" stroke="#E0791C" strokeWidth={2.5} fill="url(#hwGradG)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
        <div className="hw-panel">
          <div className="hw-panel-head"><div className="hw-panel-title">Ingresos por categoría</div></div>
          <div style={{ padding: "14px 12px 4px" }}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={catData} layout="vertical" margin={{ top: 4, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 5" horizontal={false} stroke="#EDEEF2" />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} tickFormatter={moneyShort} />
                <YAxis type="category" dataKey="categoria" tick={{ fontSize: 11, fill: "#151A24" }} axisLine={false} tickLine={false} width={110} />
                <Tooltip formatter={(v) => money(v)} contentStyle={{ borderRadius: 10, border: "1px solid #E7E9EF", fontSize: 12 }} />
                <Bar dataKey="total" radius={[0, 6, 6, 0]}>
                  {catData.map((d, i) => <Cell key={i} fill={CAT_COLORS[d.categoria] || "#8B93A1"} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            {catData.length === 0 && <div className="hw-empty" style={{ padding: 20 }}>Sin datos todavía</div>}
          </div>
        </div>

        <div className="hw-panel">
          <div className="hw-panel-head"><div className="hw-panel-title">Top 5 productos vendidos (cantidad)</div></div>
          <div style={{ padding: "14px 12px 4px" }}>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={topProductos} layout="vertical" margin={{ top: 4, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 5" horizontal={false} stroke="#EDEEF2" />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} allowDecimals={false} />
                <YAxis type="category" dataKey="nombre" tick={{ fontSize: 11, fill: "#151A24" }} axisLine={false} tickLine={false} width={110} />
                <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #E7E9EF", fontSize: 12 }} />
                <Bar dataKey="cantidad" radius={[0, 6, 6, 0]} fill="#3F6FD1" />
              </BarChart>
            </ResponsiveContainer>
            {topProductos.length === 0 && <div className="hw-empty" style={{ padding: 20 }}>Sin datos todavía</div>}
          </div>
        </div>
      </div>

      <div className="hw-panel">
        <div className="hw-panel-head"><div className="hw-panel-title">Cotizaciones por estado</div></div>
        <div style={{ padding: "14px 12px 4px" }}>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={cotizData} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#EDEEF2" />
              <XAxis dataKey="estado" tick={{ fontSize: 12, fill: "#151A24" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip contentStyle={{ borderRadius: 10, border: "1px solid #E7E9EF", fontSize: 12 }} />
              <Bar dataKey="cantidad" radius={[6, 6, 0, 0]}>
                {cotizData.map((d, i) => <Cell key={i} fill={d.estado === "Aprobada" ? "#2F9E67" : d.estado === "Rechazada" ? "#C24F3A" : "#E0952E"} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function Abonos({ facturas, setFacturas, abonosPagos, setAbonosPagos, cuentasBancarias = [], movimientosBancarios = [], setMovimientosBancarios }) {
  const [facturaId, setFacturaId] = useState("");
  const [monto, setMonto] = useState("");
  const [metodo, setMetodo] = useState("Efectivo");
  const [nota, setNota] = useState("");

  const pendientes = facturas
    .filter((f) => f.estado === "Pendiente" || f.estado === "Abonada")
    .map((f) => {
      const total = calcTotal(f.items, f.aplicaItbis).total;
      const pagado = abonosPagos.filter((a) => a.facturaId === f.id).reduce((s, a) => s + Number(a.monto), 0);
      return { ...f, total, pagado, pendiente: total - pagado };
    })
    .filter((f) => f.pendiente > 0.009);

  function registrarAbono() {
    const f = pendientes.find((f) => f.id === facturaId);
    if (!f || !monto) return;
    const montoNum = Number(monto);
    if (!(montoNum > 0)) { alert("Escribe un monto mayor que cero."); return; }
    if (montoNum > f.pendiente + 0.01) { alert("El monto es mayor que el saldo pendiente de esta factura (" + money(f.pendiente) + ")."); return; }
    const nuevoAbono = { id: uid(), facturaId: f.id, monto: montoNum, fecha: new Date().toISOString().slice(0, 10), metodo, nota };
    setAbonosPagos([...abonosPagos, nuevoAbono]);
    if (f.pagado + montoNum >= f.total - 0.01) {
      setFacturas(facturas.map((x) => (x.id === f.id ? { ...x, estado: "Pagada" } : x)));
    } else if (f.estado === "Pendiente") {
      setFacturas(facturas.map((x) => (x.id === f.id ? { ...x, estado: "Abonada" } : x)));
    }
    // Si el abono es por transferencia, entra solo a la cuenta bancaria predeterminada.
    if (metodo === "Transferencia" && setMovimientosBancarios) {
      const cuentaPred = cuentasBancarias.find((c) => c.esPredeterminada) || cuentasBancarias.find((c) => !esCuentaCredito(c));
      if (cuentaPred) {
        setMovimientosBancarios([...movimientosBancarios, {
          id: uid(), cuentaId: cuentaPred.id, tipo: "Abono de factura (transferencia)", monto: montoNum,
          descripcion: `Abono factura ${f.ncf} · ${f.clienteNombre}`, fechaHora: new Date().toISOString(), facturaId: f.id,
        }]);
      } else {
        alert("El abono se guardó, pero no se pudo registrar en Bancos porque todavía no tienes ninguna cuenta bancaria creada.");
      }
    }
    setFacturaId("");
    setMonto("");
    setNota("");
  }

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Abonos</div><div className="hw-sub">Pagos parciales a facturas a crédito</div></div>
      </div>

      <div className="hw-panel" style={{ padding: 16, marginBottom: 16 }}>
        <div style={{ fontWeight: 600, marginBottom: 10 }}>Registrar abono</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select className="hw-select" value={facturaId} onChange={(e) => setFacturaId(e.target.value)} style={{ flex: 1, minWidth: 220 }}>
            <option value="">Selecciona una factura pendiente...</option>
            {pendientes.map((f) => <option key={f.id} value={f.id}>{f.ncf} · {f.clienteNombre} · Pendiente: {money(f.pendiente)}</option>)}
          </select>
          <input className="hw-input" type="number" placeholder="Monto" value={monto} onChange={(e) => setMonto(e.target.value)} style={{ maxWidth: 130 }} />
          <select className="hw-select" value={metodo} onChange={(e) => setMetodo(e.target.value)} style={{ maxWidth: 150 }}>
            <option>Efectivo</option><option>Transferencia</option><option>Tarjeta</option>
          </select>
          <input className="hw-input" placeholder="Nota (opcional)" value={nota} onChange={(e) => setNota(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
          <button className="hw-btn" onClick={registrarAbono}><Plus size={14} /> Registrar</button>
        </div>
      </div>

      <div className="hw-panel" style={{ marginBottom: 16 }}>
        <table className="hw-table hw-t-abonospend">
          <thead><tr><th>NCF</th><th>Cliente</th><th>Total</th><th>Pagado</th><th>Pendiente</th></tr></thead>
          <tbody>
            {pendientes.map((f) => (
              <tr key={f.id}>
                <td className="hw-mono">{f.ncf}</td><td>{f.clienteNombre}</td><td>{money(f.total)}</td><td>{money(f.pagado)}</td>
                <td style={{ fontWeight: 600, color: "var(--red)" }}>{money(f.pendiente)}</td>
              </tr>
            ))}
            {pendientes.length === 0 && <tr><td colSpan={5} className="hw-empty">No hay facturas con saldo pendiente</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="hw-panel">
        <div style={{ padding: "14px 16px", fontWeight: 600 }}>Historial de abonos</div>
        <table className="hw-table hw-t-abonoshist">
          <thead><tr><th>Fecha</th><th>Factura</th><th>Monto</th><th>Método</th><th>Nota</th></tr></thead>
          <tbody>
            {abonosPagos.slice().reverse().map((a) => {
              const f = facturas.find((f) => f.id === a.facturaId);
              return (
                <tr key={a.id}>
                  <td>{fmtFecha(a.fecha)}</td><td className="hw-mono">{f?.ncf || "—"}</td><td>{money(a.monto)}</td><td>{a.metodo}</td><td>{a.nota}</td>
                </tr>
              );
            })}
            {abonosPagos.length === 0 && <tr><td colSpan={5} className="hw-empty">Sin abonos registrados todavía</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RespaldoPanel({ negocioConfig, clientes, facturas, cotizaciones, productos, compras, gastos, recepciones, ordenes, permisos, cajaSesiones, cajaMovimientos, abonosPagos, cuentasBancarias, movimientosBancarios }) {
  const [descargando, setDescargando] = useState(false);

  function descargarRespaldo() {
    setDescargando(true);
    try {
      const respaldo = {
        tipo: "respaldo-henriquez-sistema",
        version: 1,
        generadoEn: new Date().toISOString(),
        negocio: negocioConfig[0] || null,
        clientes, facturas, cotizaciones, productos, compras, gastos,
        recepciones, ordenes, permisos, cajaSesiones, cajaMovimientos, abonosPagos,
        cuentasBancarias, movimientosBancarios,
      };
      const blob = new Blob([JSON.stringify(respaldo, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const fecha = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `respaldo-henriquez-${fecha}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("No se pudo generar el respaldo:", e);
      alert("No se pudo generar el respaldo. Intenta de nuevo.");
    }
    setDescargando(false);
  }

  const totalRegistros = (clientes?.length || 0) + (facturas?.length || 0) + (cotizaciones?.length || 0) + (productos?.length || 0) + (compras?.length || 0);

  return (
    <div className="hw-panel" style={{ padding: 20, maxWidth: 480, marginTop: 20 }}>
      <div style={{ fontWeight: 700, marginBottom: 6 }}>Respaldo de datos</div>
      <div style={{ fontSize: 12.5, color: "var(--muted)", marginBottom: 12 }}>
        Descarga una copia completa de toda tu información (clientes, facturas, cotizaciones, productos, compras, recepciones, órdenes, caja y abonos) en un archivo. Guárdalo en un lugar seguro (Google Drive, tu correo, una memoria USB) — te recomendamos hacerlo todos los días, por ejemplo al mediodía, o antes de cualquier cambio importante.
      </div>
      <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 12 }}>Actualmente hay {totalRegistros} registros en total.</div>
      <button className="hw-btn" style={{ width: "100%", justifyContent: "center" }} disabled={descargando} onClick={descargarRespaldo}>
        <Download size={15} /> {descargando ? "Preparando..." : "Descargar respaldo completo"}
      </button>
      <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 10 }}>
        Si alguna vez necesitas restaurar esta información porque algo salió mal, envíanos este archivo y lo usamos para reconstruir tus datos.
      </div>
    </div>
  );
}

function CambiarContrasenaPanel({ miEmail }) {
  const [actual, setActual] = useState(false);
  const [nueva, setNueva] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function cambiar() {
    if (nueva.length < 6) { alert("La contraseña nueva debe tener al menos 6 caracteres."); return; }
    if (nueva !== confirmar) { alert("Las dos contraseñas no coinciden."); return; }
    setGuardando(true);
    const { error } = await supabase.auth.updateUser({ password: nueva });
    setGuardando(false);
    if (error) { alert("No se pudo cambiar la contraseña: " + error.message); return; }
    setNueva("");
    setConfirmar("");
    setActual(false);
    alert("Listo — tu contraseña se actualizó correctamente.");
  }

  return (
    <div className="hw-panel" style={{ padding: 20, maxWidth: 480, marginTop: 20 }}>
      <div style={{ fontWeight: 700, marginBottom: 6 }}>Mi contraseña</div>
      <div style={{ fontSize: 12.5, color: "var(--muted)", marginBottom: 12 }}>
        Cuenta: {miEmail}. Cambia aquí la contraseña con la que inicias sesión en el sistema.
      </div>
      {!actual ? (
        <button className="hw-btn ghost" onClick={() => setActual(true)}>Cambiar contraseña</button>
      ) : (
        <>
          <FieldRow label="Nueva contraseña">
            <input className="hw-input" type="password" value={nueva} onChange={(e) => setNueva(e.target.value)} />
          </FieldRow>
          <FieldRow label="Confirmar nueva contraseña">
            <input className="hw-input" type="password" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} />
          </FieldRow>
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <button className="hw-btn" style={{ flex: 1, justifyContent: "center" }} disabled={guardando} onClick={cambiar}>{guardando ? "Guardando..." : "Guardar nueva contraseña"}</button>
            <button className="hw-btn ghost" style={{ flex: 1, justifyContent: "center" }} onClick={() => { setActual(false); setNueva(""); setConfirmar(""); }}>Cancelar</button>
          </div>
        </>
      )}
    </div>
  );
}

function Ajustes({
  negocioConfig, setNegocioConfig, esAdmin, miEmail,
  setClientes, setFacturas, setCotizaciones, setProductos, setCompras, setGastos,
  setRecepciones, setOrdenes, setCajaSesiones, setCajaMovimientos, setAbonosPagos,
  clientes, facturas, cotizaciones, productos, compras, gastos, recepciones, ordenes,
  permisos, cajaSesiones, cajaMovimientos, abonosPagos,
  cuentasBancarias, movimientosBancarios,
}) {
  const actual = negocioConfig[0] || BUSINESS;
  const [form, setForm] = useState({ nombre: actual.nombre || "", eslogan: actual.eslogan || "", direccion: actual.direccion || "", telefono: actual.telefono || "", rnc: actual.rnc || "", logo: actual.logo || "", instagram: actual.instagram || "", tasaDolar: actual.tasaDolar || "" });
  const [guardado, setGuardado] = useState(false);
  const [errorLogo, setErrorLogo] = useState("");
  const [confirmacionReset, setConfirmacionReset] = useState("");
  const cargadoRef = useRef(false);
  const FRASE_RESET = "BORRAR TODO";

  function reiniciarSistema() {
    if (confirmacionReset.trim().toUpperCase() !== FRASE_RESET) return;
    const seguro = window.confirm(
      "Esto va a borrar PERMANENTEMENTE: clientes, facturas, cotizaciones, productos, compras a suplidores, gastos, recepciones de equipos, órdenes de trabajo, caja y abonos.\n\nEl logo, los datos del negocio y los usuarios con acceso NO se van a borrar.\n\nEsta acción no se puede deshacer. ¿Estás completamente seguro?"
    );
    if (!seguro) return;
    setClientes([]);
    setFacturas([]);
    setCotizaciones([]);
    setProductos([]);
    setCompras([]);
    setGastos([]);
    setRecepciones([]);
    setOrdenes([]);
    setCajaSesiones([]);
    setCajaMovimientos([]);
    setAbonosPagos([]);
    setConfirmacionReset("");
    alert("Listo — el sistema quedó reiniciado. Todos los datos del negocio se borraron.");
  }

  useEffect(() => {
    if (negocioConfig[0] && !cargadoRef.current) {
      const n = negocioConfig[0];
      setForm({ nombre: n.nombre || "", eslogan: n.eslogan || "", direccion: n.direccion || "", telefono: n.telefono || "", rnc: n.rnc || "", logo: n.logo || "", instagram: n.instagram || "", tasaDolar: n.tasaDolar || "" });
      cargadoRef.current = true;
    }
  }, [negocioConfig]);

  function subirLogo(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorLogo("");
    if (file.size > 350 * 1024) {
      setErrorLogo("La imagen es muy pesada. Usa un logo más liviano (menos de 350KB) para que la app no se ponga lenta.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, logo: reader.result }));
    reader.readAsDataURL(file);
  }

  function guardar() {
    if (negocioConfig[0]) {
      setNegocioConfig(negocioConfig.map((n) => (n.id === negocioConfig[0].id ? { ...n, ...form, tasaDolar: Number(form.tasaDolar) || 0 } : n)));
    } else {
      setNegocioConfig([...negocioConfig, { id: uid(), ...form, tasaDolar: Number(form.tasaDolar) || 0 }]);
    }
    setGuardado(true);
    setTimeout(() => setGuardado(false), 2500);
  }

  if (!esAdmin) {
    return (
      <div>
        <div className="hw-header"><div><div className="hw-title">Ajustes</div><div className="hw-sub">Información del negocio</div></div></div>
        <div className="hw-panel" style={{ padding: 20 }}>
          <div><b>Nombre:</b> {actual.nombre}</div>
          {actual.eslogan && <div><b>Eslogan:</b> {actual.eslogan}</div>}
          <div><b>Dirección:</b> {actual.direccion}</div>
          <div><b>Teléfono:</b> {actual.telefono}</div>
          {actual.rnc && <div><b>RNC:</b> {actual.rnc}</div>}
          <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 10 }}>Solo un administrador puede editar estos datos.</div>
        </div>
        <CambiarContrasenaPanel miEmail={miEmail} />
      </div>
    );
  }

  return (
    <div>
      <div className="hw-header"><div><div className="hw-title">Ajustes</div><div className="hw-sub">Datos de tu negocio (aparecen en toda la app, facturas y cotizaciones)</div></div></div>
      <div className="hw-panel" style={{ padding: 20, maxWidth: 480 }}>
        <FieldRow label="Nombre del negocio">
          <input className="hw-input" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
        </FieldRow>
        <FieldRow label="Eslogan (opcional)">
          <input className="hw-input" placeholder="Ej. Seguridad y tecnología para tu hogar y negocio" value={form.eslogan} onChange={(e) => setForm({ ...form, eslogan: e.target.value })} />
        </FieldRow>
        <FieldRow label="Dirección">
          <input className="hw-input" value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} />
        </FieldRow>
        <FieldRow label="Teléfono / WhatsApp">
          <input className="hw-input" value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} />
        </FieldRow>
        <FieldRow label="RNC">
          <input className="hw-input" value={form.rnc} onChange={(e) => setForm({ ...form, rnc: e.target.value })} />
        </FieldRow>
        <FieldRow label="Instagram (para el código QR de la factura)">
          <input className="hw-input" placeholder="https://instagram.com/tu_usuario" value={form.instagram} onChange={(e) => setForm({ ...form, instagram: e.target.value })} />
          <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 4 }}>Si lo llenas, el código QR de las facturas y cotizaciones llevará al cliente directo a tu Instagram en vez del resumen de la factura.</div>
        </FieldRow>
        <FieldRow label="Tasa del dólar (RD$ por cada US$1)">
          <input className="hw-input" type="number" step="0.01" placeholder="Ej. 60.50" value={form.tasaDolar} onChange={(e) => setForm({ ...form, tasaDolar: e.target.value })} />
          <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 4 }}>Si la llenas, las facturas y cotizaciones mostrarán también el Subtotal, el ITBIS y el Total en dólares usando esta tasa. Déjala vacía para no mostrar dólares. Cámbiala aquí cuando cambie la tasa.</div>
        </FieldRow>
        <FieldRow label="Logo del negocio (opcional)">
          {form.logo && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <img src={form.logo} alt="Logo" style={{ height: 48, borderRadius: 6, border: "1px solid var(--line)", background: "#fff", padding: 2 }} />
              <button className="hw-btn ghost small" onClick={() => setForm({ ...form, logo: "" })}>Quitar logo</button>
            </div>
          )}
          <input className="hw-input" type="file" accept="image/*" onChange={subirLogo} />
          <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 4 }}>Usa una imagen cuadrada o rectangular pequeña (PNG con fondo transparente se ve mejor). Aparecerá en las facturas y cotizaciones impresas.</div>
          {errorLogo && <div style={{ fontSize: 12, color: "var(--red)", marginTop: 4 }}>{errorLogo}</div>}
        </FieldRow>
        <button className="hw-btn" style={{ width: "100%", justifyContent: "center", marginTop: 10 }} onClick={guardar}>Guardar cambios</button>
        {guardado && <div style={{ color: "var(--green)", fontSize: 13, marginTop: 8, textAlign: "center" }}>Guardado — ya se actualizó en toda la app.</div>}
      </div>

      <RespaldoPanel
        negocioConfig={negocioConfig} clientes={clientes} facturas={facturas} cotizaciones={cotizaciones}
        productos={productos} compras={compras} gastos={gastos} recepciones={recepciones} ordenes={ordenes}
        permisos={permisos} cajaSesiones={cajaSesiones} cajaMovimientos={cajaMovimientos} abonosPagos={abonosPagos}
        cuentasBancarias={cuentasBancarias} movimientosBancarios={movimientosBancarios}
      />

      <CambiarContrasenaPanel miEmail={miEmail} />

      <div className="hw-panel" style={{ padding: 20, maxWidth: 480, marginTop: 20, border: "1px solid var(--red)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, color: "var(--red)", marginBottom: 6 }}>
          <ShieldAlert size={18} /> Zona de peligro — Reiniciar sistema
        </div>
        <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 12 }}>
          Esto borra PERMANENTEMENTE todos los clientes, facturas, cotizaciones, productos, compras, recepciones, órdenes de trabajo, caja y abonos. No se puede deshacer. El logo, los datos del negocio y los usuarios con acceso se mantienen.
        </div>
        <FieldRow label={`Para confirmar, escribe exactamente: ${FRASE_RESET}`}>
          <input className="hw-input" value={confirmacionReset} onChange={(e) => setConfirmacionReset(e.target.value)} placeholder={FRASE_RESET} />
        </FieldRow>
        <button
          className="hw-btn soft-red"
          style={{ width: "100%", justifyContent: "center", marginTop: 6 }}
          disabled={confirmacionReset.trim().toUpperCase() !== FRASE_RESET}
          onClick={reiniciarSistema}
        >
          <AlertTriangle size={15} /> Borrar todos los datos y reiniciar
        </button>
      </div>
    </div>
  );
}

const MODULOS_ASIGNABLES = NAV.filter((n) => n.id !== "dashboard" && n.id !== "usuarios");

function UsuariosAdmin({ permisos, setPermisos, miEmail }) {
  const [nuevoEmail, setNuevoEmail] = useState("");
  const [nuevosModulos, setNuevosModulos] = useState([]);

  function toggleModulo(persona, moduloId) {
    const tiene = persona.modulos?.includes(moduloId);
    const modulos = tiene ? persona.modulos.filter((m) => m !== moduloId) : [...(persona.modulos || []), moduloId];
    setPermisos(permisos.map((p) => (p.id === persona.id ? { ...p, modulos } : p)));
  }

  function toggleNuevoModulo(moduloId) {
    setNuevosModulos((prev) => (prev.includes(moduloId) ? prev.filter((m) => m !== moduloId) : [...prev, moduloId]));
  }

  function agregarUsuario() {
    const correo = nuevoEmail.trim().toLowerCase();
    if (!correo) return;
    if (permisos.find((p) => p.email === correo)) { alert("Ya existe un permiso para ese correo."); return; }
    setPermisos([...permisos, { id: uid(), email: correo, esAdmin: false, modulos: nuevosModulos }]);
    setNuevoEmail("");
    setNuevosModulos([]);
  }

  function quitarUsuario(id) {
    setPermisos(permisos.filter((p) => p.id !== id));
  }

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Usuarios</div><div className="hw-sub">Controla a qué módulos tiene acceso cada persona</div></div>
      </div>

      <div className="hw-panel" style={{ padding: 20, marginBottom: 16 }}>
        <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 10 }}>
          Aquí solo controlas los <b>permisos</b>. Para que alguien pueda entrar de verdad, primero crea su correo y contraseña en Supabase (Authentication → Users → Add user), con el mismo correo que escribas aquí.
        </div>
        <FieldRow label="Correo del empleado">
          <input className="hw-input" type="email" placeholder="correo@ejemplo.com" value={nuevoEmail} onChange={(e) => setNuevoEmail(e.target.value)} />
        </FieldRow>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "8px 0 12px" }}>
          {MODULOS_ASIGNABLES.map((m) => (
            <label key={m.id} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, background: "var(--bg2, #f3f5f8)", padding: "6px 10px", borderRadius: 8, cursor: "pointer" }}>
              <input type="checkbox" checked={nuevosModulos.includes(m.id)} onChange={() => toggleNuevoModulo(m.id)} />
              {m.label}
            </label>
          ))}
        </div>
        <button className="hw-btn" onClick={agregarUsuario}><Plus size={15} /> Agregar usuario</button>
      </div>

      <div className="hw-panel">
        <table className="hw-table hw-t-usuarios">
          <thead><tr><th>Correo</th><th>Módulos permitidos</th><th></th></tr></thead>
          <tbody>
            {permisos.map((p) => (
              <tr key={p.id}>
                <td>{p.email}{p.email === miEmail && " (tú)"}{p.esAdmin && <span className="hw-badge" style={{ marginLeft: 6 }}>Administrador</span>}</td>
                <td>
                  {p.esAdmin ? "Acceso total" : (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {MODULOS_ASIGNABLES.map((m) => (
                        <label key={m.id} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12 }}>
                          <input type="checkbox" checked={p.modulos?.includes(m.id) || false} onChange={() => toggleModulo(p, m.id)} />
                          {m.label}
                        </label>
                      ))}
                    </div>
                  )}
                </td>
                <td>{!p.esAdmin && <button className="hw-btn soft-red small" onClick={() => quitarUsuario(p.id)}>Quitar</button>}</td>
              </tr>
            ))}
            {permisos.length === 0 && <tr><td colSpan={3} className="hw-empty">Sin usuarios todavía</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState(() => {
    try { return localStorage.getItem("hw_correo_recordado") || ""; } catch (e) { return ""; }
  });
  const [password, setPassword] = useState("");
  const [verPassword, setVerPassword] = useState(false);
  const [recordar, setRecordar] = useState(() => {
    try { return !!localStorage.getItem("hw_correo_recordado"); } catch (e) { return false; }
  });
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const [modo, setModo] = useState("login"); // "login" | "recuperar"
  const [enviado, setEnviado] = useState(false);

  async function entrar(e) {
    e.preventDefault();
    setError("");
    setCargando(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    setCargando(false);
    if (error) {
      const m = (error.message || "").toLowerCase();
      if (m.includes("not confirmed")) setError("Este usuario todavía no está confirmado. En Supabase (Authentication → Users) abra el usuario y confírmelo, o créelo de nuevo marcando Auto Confirm User.");
      else if (m.includes("rate limit") || error.status === 429) setError("Demasiados intentos seguidos. Espere unos minutos e intente de nuevo.");
      else if (m.includes("invalid login") || m.includes("invalid credentials")) setError("Correo o contraseña incorrectos. Si el usuario es nuevo, verifique en Supabase que el correo esté escrito igual y que tenga la contraseña que usted creó.");
      else setError("No se pudo entrar: " + error.message);
      return;
    }
    try {
      if (recordar) localStorage.setItem("hw_correo_recordado", email);
      else localStorage.removeItem("hw_correo_recordado");
    } catch (e) { /* si el navegador bloquea localStorage, no pasa nada grave */ }
  }

  async function enviarRecuperacion(e) {
    e.preventDefault();
    setError("");
    setCargando(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    setCargando(false);
    if (error) { setError("No se pudo enviar el correo: " + error.message); return; }
    setEnviado(true);
  }

  const pageStyle = {
    minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
    background: "radial-gradient(circle at 30% 20%, #1B2A41 0%, #0c1420 55%, #070c14 100%)",
  };
  const cardOuter = { position: "relative", width: 460, maxWidth: "100%" };
  const glassCard = {
    position: "relative", width: "100%", boxSizing: "border-box", padding: "84px 44px 48px", minHeight: 600,
    display: "flex", flexDirection: "column",
    background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.18)",
    borderRadius: 30, backdropFilter: "blur(18px)", WebkitBackdropFilter: "blur(18px)",
    boxShadow: "0 2px 10px rgba(0,0,0,0.25), 0 40px 90px -20px rgba(23,122,99,0.55), 0 70px 130px -35px rgba(0,0,0,0.65)",
  };
  const avatar = {
    position: "absolute", top: -46, left: "50%", transform: "translateX(-50%)",
    width: 92, height: 92, borderRadius: "50%", background: "rgba(255,255,255,0.12)",
    border: "1px solid rgba(255,255,255,0.3)", display: "flex", alignItems: "center", justifyContent: "center",
    boxShadow: "0 12px 30px rgba(0,0,0,0.4)",
  };
  const fieldWrap = { position: "relative", margin: "0 0 20px" };
  const fieldIcon = { position: "absolute", left: 15, top: "50%", transform: "translateY(-50%)", opacity: 0.65, pointerEvents: "none" };
  const loginStyles = `
    @keyframes hwLoginFloat { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-14px); } }
    @keyframes hwLoginGlow { 0%, 100% { opacity: .5; transform: translateX(-50%) scale(1); } 50% { opacity: .9; transform: translateX(-50%) scale(1.1); } }
    .hw-login-card { animation: hwLoginFloat 5s ease-in-out infinite; }
    .hw-login-glow { animation: hwLoginGlow 5s ease-in-out infinite; }
    @media (prefers-reduced-motion: reduce) {
      .hw-login-card, .hw-login-glow { animation: none !important; }
    }
  `;
  const inputStyle = { width: "100%", boxSizing: "border-box", padding: "14px 14px 14px 44px", borderRadius: 11, border: "1px solid rgba(255,255,255,0.2)", background: "rgba(255,255,255,0.08)", color: "#fff", fontSize: 15.5 };
  const btnStyle = { width: "100%", marginTop: 8, padding: "16px 0", borderRadius: 12, border: "none", background: "linear-gradient(135deg, #177A63, #0F5C49)", color: "#fff", fontWeight: 700, fontSize: 16, cursor: "pointer", boxShadow: "0 8px 20px rgba(23,122,99,0.45)" };
  const linkStyle = { display: "block", width: "100%", textAlign: "center", marginTop: 20, background: "none", border: "none", color: "rgba(255,255,255,0.65)", fontSize: 13.5, cursor: "pointer", textDecoration: "underline" };
  const glow = { position: "absolute", left: "50%", bottom: -26, width: "80%", height: 60, background: "#177A63", filter: "blur(40px)", borderRadius: "50%", opacity: 0.6 };

  if (modo === "recuperar") {
    return (
      <div style={pageStyle}>
        <style>{loginStyles}</style>
        <div style={cardOuter}>
          <div className="hw-login-glow" style={glow} />
          <form className="hw-login-card" onSubmit={enviarRecuperacion} style={glassCard}>
          <div style={avatar}><Mail size={36} color="#fff" /></div>
          <div style={{ fontFamily: "'Space Grotesk',sans-serif", fontWeight: 700, fontSize: 25, color: "#fff", marginBottom: 6, textAlign: "center" }}>Recuperar contraseña</div>
          <div style={{ fontSize: 14, color: "rgba(255,255,255,0.6)", marginBottom: 28, textAlign: "center", lineHeight: 1.5 }}>Escribe el correo con el que inicias sesión y te enviaremos un enlace para crear una nueva contraseña.</div>
          {enviado ? (
            <div style={{ color: "#8fe3c0", fontSize: 14.5, marginBottom: 4, lineHeight: 1.6, textAlign: "center" }}>
              Listo — revisa el correo <b>{email}</b>. Te enviamos un enlace para crear una nueva contraseña (si no lo ves, revisa la carpeta de spam).
            </div>
          ) : (
            <>
              <div style={fieldWrap}>
                <Mail size={18} style={fieldIcon} color="#fff" />
                <input type="email" required placeholder="Correo" value={email} onChange={(e) => setEmail(e.target.value)} style={inputStyle} />
              </div>
              {error && <div style={{ color: "#ff8080", fontSize: 13, marginBottom: 10, textAlign: "center" }}>{error}</div>}
              <button type="submit" disabled={cargando} style={btnStyle}>{cargando ? "Enviando..." : "Enviar enlace de recuperación"}</button>
            </>
          )}
          <button type="button" onClick={() => { setModo("login"); setError(""); setEnviado(false); }} style={linkStyle}>Volver a iniciar sesión</button>
          </form>
          <div style={{ marginTop: 24, textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.35)", letterSpacing: 0.3 }}>
            Henriquez Systems · © {new Date().getFullYear()} Ing. Henríquez
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={pageStyle}>
      <style>{loginStyles}</style>
      <div style={cardOuter}>
        <div className="hw-login-glow" style={glow} />
        <form className="hw-login-card" onSubmit={entrar} style={glassCard}>
        <div style={avatar}><User size={40} color="#fff" /></div>
        <div style={{ fontFamily: "'Space Grotesk',sans-serif", fontWeight: 700, fontSize: 23, color: "#fff", marginBottom: 6, textAlign: "center", lineHeight: 1.25 }}>Ingeniería y Tecnología Henríquez</div>
        <div style={{ fontSize: 14, color: "rgba(255,255,255,0.55)", marginBottom: 32, textAlign: "center" }}>Inicia sesión para continuar</div>

        <div style={fieldWrap}>
          <User size={18} style={fieldIcon} color="#fff" />
          <input type="email" required placeholder="Correo" value={email} onChange={(e) => setEmail(e.target.value)} style={inputStyle} />
        </div>
        <div style={fieldWrap}>
          <Lock size={18} style={fieldIcon} color="#fff" />
          <input data-sin-mayuscula="true" autoComplete="current-password" type={verPassword ? "text" : "password"} required placeholder="Contraseña" value={password} onChange={(e) => setPassword(e.target.value)}
            style={{ ...inputStyle, paddingRight: 44 }} />
          <button type="button" onClick={() => setVerPassword((v) => !v)}
            style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", padding: 0, cursor: "pointer", opacity: 0.65, display: "flex" }}
            aria-label={verPassword ? "Ocultar contraseña" : "Mostrar contraseña"}>
            {verPassword ? <EyeOff size={18} color="#fff" /> : <Eye size={18} color="#fff" />}
          </button>
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: "rgba(255,255,255,0.75)", marginBottom: 8, cursor: "pointer" }}>
          <input type="checkbox" checked={recordar} onChange={(e) => setRecordar(e.target.checked)} style={{ width: 15, height: 15 }} />
          Recordar mi correo
        </label>

        {error && <div style={{ color: "#ff8080", fontSize: 13, marginTop: 8, marginBottom: 8, textAlign: "center" }}>{error}</div>}
        <button type="submit" disabled={cargando} style={btnStyle}>
          {cargando ? "Entrando..." : "Entrar"}
        </button>
        <button type="button" onClick={() => { setModo("recuperar"); setError(""); }} style={linkStyle}>¿Olvidaste tu contraseña?</button>
        </form>
        <div style={{ marginTop: 24, textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.35)", letterSpacing: 0.3 }}>
          Henriquez Systems · © {new Date().getFullYear()} Ing. Henríquez
        </div>
      </div>
    </div>
  );
}

function RestablecerContrasena({ onListo }) {
  const [pass, setPass] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function guardar(e) {
    e.preventDefault();
    setError("");
    if (pass.length < 6) { setError("La contraseña debe tener al menos 6 caracteres."); return; }
    if (pass !== confirmar) { setError("Las contraseñas no coinciden."); return; }
    setCargando(true);
    const { error } = await supabase.auth.updateUser({ password: pass });
    setCargando(false);
    if (error) { setError("No se pudo actualizar: " + error.message); return; }
    alert("Listo — tu contraseña se actualizó correctamente.");
    onListo();
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg, #0c1420)", padding: 16 }}>
      <form onSubmit={guardar} style={{ width: 340, maxWidth: "100%", background: "var(--panel, #121b29)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 16, padding: 28 }}>
        <div style={{ fontFamily: "'Space Grotesk',sans-serif", fontWeight: 700, fontSize: 20, color: "#fff", marginBottom: 4 }}>Crear nueva contraseña</div>
        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.5)", marginBottom: 20 }}>Escribe tu nueva contraseña para el sistema.</div>
        <label style={{ fontSize: 12.5, color: "rgba(255,255,255,0.7)" }}>Nueva contraseña</label>
        <input type="password" required value={pass} onChange={(e) => setPass(e.target.value)}
          style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 9, border: "1px solid rgba(255,255,255,0.15)", background: "rgba(255,255,255,0.04)", color: "#fff", margin: "6px 0 14px", fontSize: 14 }} />
        <label style={{ fontSize: 12.5, color: "rgba(255,255,255,0.7)" }}>Confirmar contraseña</label>
        <input type="password" required value={confirmar} onChange={(e) => setConfirmar(e.target.value)}
          style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 9, border: "1px solid rgba(255,255,255,0.15)", background: "rgba(255,255,255,0.04)", color: "#fff", margin: "6px 0 6px", fontSize: 14 }} />
        {error && <div style={{ color: "#ff8080", fontSize: 12.5, marginBottom: 10 }}>{error}</div>}
        <button type="submit" disabled={cargando}
          style={{ width: "100%", marginTop: 14, padding: "11px 0", borderRadius: 10, border: "none", background: "#177A63", color: "#fff", fontWeight: 600, fontSize: 14, cursor: "pointer" }}>
          {cargando ? "Guardando..." : "Guardar nueva contraseña"}
        </button>
      </form>
    </div>
  );
}

function Panel({ session }) {
  const [tab, setTab] = useState("dashboard");
  const [clientes, setClientes] = useSupabaseState("clientes");
  const [productos, setProductos] = useSupabaseState("productos");
  const [facturas, setFacturas] = useSupabaseState("facturas");
  const [cotizaciones, setCotizaciones] = useSupabaseState("cotizaciones");
  const [recepciones, setRecepciones] = useSupabaseState("recepciones");
  const [ordenes, setOrdenes] = useSupabaseState("ordenes");
  const [permisos, setPermisos] = useSupabaseState("permisos_usuario");
  const [cajaSesiones, setCajaSesiones] = useSupabaseState("caja_sesiones");
  const [cajaMovimientos, setCajaMovimientos] = useSupabaseState("caja_movimientos");
  const [negocioConfig, setNegocioConfig] = useSupabaseState("negocio_config");
  const [abonosPagos, setAbonosPagos] = useSupabaseState("abonos_pagos");
  const [compras, setCompras] = useSupabaseState("compras");
  const [gastos, setGastos] = useSupabaseState("gastos");
  const [empleados, setEmpleados] = useSupabaseState("empleados");
  const [pagosNomina, setPagosNomina] = useSupabaseState("pagos_nomina");
  const [registroHoras, setRegistroHoras, recargarHoras] = useSupabaseState("registro_horas");
  const [ausencias, setAusencias] = useSupabaseState("ausencias");
  const [cuentasBancarias, setCuentasBancarias] = useSupabaseState("cuentas_bancarias");
  const [movimientosBancarios, setMovimientosBancarios] = useSupabaseState("movimientos_bancarios");
  const [agenda, setAgenda] = useSupabaseState("agenda");
  const agendaPendHoy = agenda.filter((c) => c.fecha === hoyLocal() && c.estado !== "Cumplido").length;
  const negocio = negocioConfig[0] || BUSINESS;

  const miEmail = session?.user?.email || "";
  const miPermiso = permisos.find((p) => p.email === miEmail);
  const esAdmin = !!miPermiso?.esAdmin;
  const modulosPermitidos = esAdmin
    ? NAV.map((n) => n.id)
    : ["dashboard", ...(miPermiso?.modulos || [])];
  const puedeVer = (id) => id === "dashboard" || (id === "usuarios" ? esAdmin : modulosPermitidos.includes(id));

  return (
    <div style={{ "--ink": "#151A24", "--bg": "#F3F4F6", "--panel": "#FFFFFF", "--navy": "#0A1E45", "--navy2": "#12306B", "--accent": "#1D4ED8", "--accent2": "#1E40AF", "--accent-soft": "#E8EFFD", "--teal": "#0F6E84", "--teal-soft": "#DFF0F3", "--green": "#2F9E67", "--green-soft": "#E1F5EA", "--red": "#C24F3A", "--red-soft": "#FBE7E3", "--blue": "#3F6FD1", "--blue-soft": "#E5EBFB", "--purple": "#8B5FBF", "--purple-soft": "#EFE6F7", "--jade": "#177A63", "--jade-soft": "#DCF1EA", "--line": "#E7E9EF", "--muted": "#6B7280" }}
      className="hw-root">
      <style>{`
        .hw-root{font-family:'Inter',system-ui,sans-serif;color:var(--ink);background:var(--bg);height:100vh;display:flex;overflow:hidden;}
        .hw-root *{box-sizing:border-box;}
        .hw-mono{font-family:'IBM Plex Mono',monospace;}
        .hw-display{font-family:'Space Grotesk','Inter',sans-serif;}
        .hw-sidebar{width:240px;background:#0A1E45;color:#fff;display:flex;flex-direction:column;flex-shrink:0;height:100vh;overflow-y:auto;position:sticky;top:0;}
        .hw-brand{padding:22px 20px 18px;border-bottom:1px solid rgba(255,255,255,0.08);}
        .hw-brand-name{font-family:'Space Grotesk',sans-serif;font-weight:600;font-size:16px;line-height:1.25;}
        .hw-brand-sub{font-size:11px;color:rgba(255,255,255,0.5);margin-top:4px;letter-spacing:.04em;text-transform:uppercase;}
        .hw-nav{padding:16px 12px;display:flex;flex-direction:column;gap:5px;flex:1;}
        .hw-nav-btn{display:flex;align-items:center;gap:11px;padding:4px 10px 4px 6px;border-radius:10px;border:1px solid rgba(255,255,255,0.20);background:transparent;color:#DCE5F8;font-size:13.5px;cursor:pointer;text-align:left;transition:all .18s ease;}
        .hw-nav-btn:hover{background:rgba(255,255,255,0.07);color:#fff;border-color:rgba(140,190,255,0.6);}
        .hw-nav-ico{width:30px;height:30px;border-radius:8px;background:rgba(80,140,255,0.16);border:1px solid rgba(140,190,255,0.25);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;}
        .hw-nav-txt{line-height:1.2;letter-spacing:.005em;}
        .hw-nav-btn.colored{color:#DCE5F8;font-weight:500;box-shadow:none;}
        .hw-nav-btn.colored:hover{color:#fff;border-color:rgba(140,190,255,0.6);}
        .hw-nav-btn.colored.active{font-weight:700;color:#fff;}
        .hw-nav-btn.active .hw-nav-ico{background:rgba(80,140,255,0.55);}
        .hw-nav-btn.active{background:rgba(70,130,255,0.28);border-color:rgba(140,190,255,0.8);color:#fff;}
        .hw-sidebar-foot{padding:16px 20px;border-top:1px solid rgba(255,255,255,0.08);font-size:11px;color:rgba(255,255,255,0.45);}
        .hw-main{flex:1;padding:28px 34px;min-width:0;height:100vh;overflow-y:auto;}
        .hw-main::-webkit-scrollbar{width:8px;}
        .hw-main::-webkit-scrollbar-thumb{background:#D7D9E0;border-radius:10px;}
        .hw-sidebar::-webkit-scrollbar{width:6px;}
        .hw-sidebar::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.15);border-radius:10px;}

        .hw-header{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:22px;}
        .hw-title{font-family:'Space Grotesk',sans-serif;font-size:22px;font-weight:600;}
        .hw-sub{color:var(--muted);font-size:13px;margin-top:2px;}
        .hw-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:20px;}
        .hw-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:16px 18px;transition:all .18s ease;box-shadow:0 1px 2px rgba(16,24,39,0.03);}
        .hw-card:hover{box-shadow:0 8px 20px rgba(16,24,39,0.08);transform:translateY(-2px);border-color:transparent;}
        .hw-kpi-top{display:flex;align-items:center;justify-content:space-between;}
        .hw-kpi-icon{width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;flex-shrink:0;}
        .hw-kpi-label{font-size:11.5px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;margin-top:12px;}
        .hw-kpi-value{font-family:'Space Grotesk',sans-serif;font-size:25px;font-weight:600;margin-top:4px;}
        .hw-panel{background:var(--panel);border:1px solid var(--line);border-radius:12px;overflow:hidden;box-shadow:0 1px 2px rgba(16,24,39,0.03);}
        .hw-panel-head{padding:14px 18px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;}
        .hw-panel-title{font-family:'Space Grotesk',sans-serif;font-weight:600;font-size:14.5px;}
        table.hw-table{width:100%;border-collapse:collapse;font-size:13px;}
        .hw-table th{text-align:left;padding:10px 18px;font-size:11px;text-transform:uppercase;letter-spacing:.03em;color:var(--muted);border-bottom:1px solid var(--line);}
        .hw-table td{padding:11px 18px;border-bottom:1px solid var(--line);vertical-align:top;}
        .hw-table tr:last-child td{border-bottom:none;}
        .hw-table tbody tr{transition:background .15s ease;}
        .hw-table tbody tr:hover{background:#FAFAFC;}
        .hw-badge{display:inline-block;padding:3px 10px;border-radius:20px;font-size:11px;font-weight:600;}
        .hw-badge.green{background:var(--green-soft);color:var(--green);}
        .hw-badge.amber{background:var(--accent-soft);color:var(--accent2);}
        .hw-badge.red{background:var(--red-soft);color:var(--red);}
        .hw-badge.blue{background:var(--blue-soft);color:var(--blue);}
        .hw-badge.grey{background:#EEF0F3;color:var(--muted);}
        .hw-btn{display:inline-flex;align-items:center;gap:6px;background:linear-gradient(135deg,var(--accent),var(--accent2));color:#fff;border:none;padding:9px 15px;border-radius:9px;font-size:13px;font-weight:600;cursor:pointer;transition:all .15s ease;box-shadow:0 2px 6px color-mix(in srgb,var(--accent) 35%,transparent);}
        .hw-btn:hover{box-shadow:0 5px 14px color-mix(in srgb,var(--accent) 50%,transparent);transform:translateY(-1px);}
        .hw-btn:active{transform:translateY(0);}
        .hw-btn.ghost{background:#fff;color:var(--ink);border:1px solid var(--line);box-shadow:none;}
        .hw-btn.ghost:hover{background:#F7F8FA;box-shadow:0 2px 6px rgba(16,24,39,0.06);}
        .hw-btn.small{padding:6px 11px;font-size:12px;border-radius:8px;}
        .hw-btn.soft-green{background:var(--green-soft);color:var(--green);box-shadow:none;}
        .hw-btn.soft-green:hover{background:#D3F0DF;box-shadow:0 3px 8px rgba(47,158,103,0.18);}
        .hw-btn.soft-red{background:var(--red-soft);color:var(--red);box-shadow:none;}
        .hw-btn.soft-red:hover{background:#F7D9D2;box-shadow:0 3px 8px rgba(194,79,58,0.18);}
        .hw-btn.soft-blue{background:var(--blue-soft);color:var(--blue);box-shadow:none;}
        .hw-btn.soft-blue:hover{background:#D6E0F8;box-shadow:0 3px 8px rgba(63,111,209,0.18);}
        .hw-btn.soft-purple{background:var(--purple-soft);color:var(--purple);box-shadow:none;}
        .hw-btn.soft-purple:hover{background:#E2D2F1;box-shadow:0 3px 8px rgba(139,95,191,0.18);}
        .hw-btn.soft-jade{background:var(--jade-soft);color:var(--jade);box-shadow:none;}
        .hw-btn.soft-jade:hover{background:#C7E8DD;box-shadow:0 3px 8px rgba(23,122,99,0.18);}
        .hw-input,.hw-select{width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:8px;font-size:13px;font-family:inherit;background:#fff;transition:border-color .15s;}
        .hw-input:focus,.hw-select:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft);}
        label.hw-label{font-size:12px;color:var(--muted);margin-bottom:4px;display:block;}
        .hw-field{margin-bottom:12px;}
        .hw-modal-overlay{position:fixed;inset:0;background:rgba(16,24,39,0.55);display:flex;align-items:center;justify-content:center;z-index:50;padding:20px;backdrop-filter:blur(2px);}
        .hw-modal{background:#fff;border-radius:14px;width:100%;max-width:520px;max-height:88vh;overflow-y:auto;padding:22px 24px;box-shadow:0 20px 50px rgba(16,24,39,0.25);}
        .hw-modal-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;}
        .hw-modal-title{font-family:'Space Grotesk',sans-serif;font-weight:600;font-size:17px;}
        .hw-modal{--muted:#3F4756;--ink:#0B1220;}
        .hw-modal label.hw-label,.hw-modal .hw-field > label,.hw-modal .hw-label{color:#0B1220 !important;font-weight:700 !important;font-size:13px !important;letter-spacing:.01em;}
        .hw-modal .hw-input,.hw-modal .hw-select,.hw-modal select,.hw-modal textarea,.hw-modal input{color:#0B1220;font-weight:500;}
        .hw-modal .hw-input::placeholder,.hw-modal textarea::placeholder{color:#6B7280;font-weight:400;}
        .hw-modal:not(.pro) .hw-modal-head{margin:-22px -24px 18px;padding:15px 24px;background:linear-gradient(135deg,var(--accent),var(--accent2));border-radius:14px 14px 0 0;box-shadow:0 3px 10px rgba(0,0,0,0.15);position:sticky;top:-22px;z-index:5;}
        .hw-modal:not(.pro) .hw-modal-title{color:#fff;font-size:17px;}
        .hw-modal:not(.pro) .hw-modal-head .hw-close{color:#fff;background:rgba(255,255,255,0.18);}
        .hw-modal:not(.pro) .hw-modal-head .hw-close:hover{background:rgba(255,255,255,0.32);}
        .hw-modal.pro{padding:0;overflow-y:auto;border-radius:16px;}
        .hw-modal.pro .hw-modal-head{margin:0;padding:16px 22px;background:linear-gradient(135deg,var(--accent),var(--accent2));color:#fff;position:sticky;top:0;z-index:5;border-radius:16px 16px 0 0;box-shadow:0 3px 10px rgba(0,0,0,0.18);}
        .hw-modal.pro .hw-modal-title{color:#fff;font-size:18px;display:flex;align-items:center;gap:10px;}
        .hw-modal.pro .hw-modal-head .hw-close{color:#fff;background:rgba(255,255,255,0.18);}
        .hw-li-actions{display:flex;gap:6px;align-items:center;}
        .hw-li-actions .hw-close{color:#4B5563;background:#EEF1F6;border:1px solid #D9DEE7;border-radius:8px;width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;padding:0;}
        .hw-li-actions .hw-close:hover{background:#FDE8E6;color:#C62828;border-color:#F2B8B3;}
        .hw-modal.pro .hw-modal-head .hw-close:hover{background:rgba(255,255,255,0.32);}
        .hw-pro-body{padding:20px 24px 26px;background:#F7F8FB;}
        .hw-sec{background:#fff;border:1px solid var(--line);border-radius:12px;margin-bottom:18px;overflow:visible;box-shadow:0 1px 3px rgba(16,24,39,0.05);}
        .hw-sec-title{display:flex;align-items:center;gap:8px;padding:9px 14px;background:linear-gradient(135deg,#3D5E8C,#5578A8);color:#fff;font-size:11.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;border-bottom:3px solid var(--accent);border-radius:11px 11px 0 0;}
        .hw-sec-body{padding:16px 18px 6px;}
        /* Formulario de factura (PC): distribución en bloques, azul */
        .hw-fac-azul .hw-modal-head{background:linear-gradient(135deg,#0A1E45,#1B4AA0) !important;}
        .hw-fac-azul .hw-pro-body{display:grid;grid-template-columns:1.45fr 1fr;gap:14px 16px;align-items:start;}
        .hw-fac-azul .hw-sec{margin-bottom:0;}
        .hw-fac-azul .hw-sec-title{background:linear-gradient(135deg,#143A7A,#2A5BB5) !important;border-bottom:3px solid #4A90FF !important;}
        .hw-fac-azul .fac-full,.hw-fac-azul .hw-fac-bottom,.hw-fac-azul .hw-fac-pie{grid-column:1/-1;}
        .hw-fac-azul .hw-sec-body.fac-3{display:grid;grid-template-columns:0.8fr 2fr 0.9fr;gap:0 14px;}
        .hw-fac-bottom{display:grid;grid-template-columns:1fr 460px;gap:16px;align-items:start;}
        .hw-fac-left{display:flex;flex-direction:column;gap:14px;}
        .hw-fac-right{display:flex;flex-direction:column;gap:12px;}
        .hw-fac-azul .hw-total-box{background:linear-gradient(160deg,#0F2D63,#1B4AA0) !important;border-left:6px solid #4A90FF !important;margin:0 !important;}
        .hw-tb-row{display:flex;justify-content:space-between;align-items:center;font-size:13.5px;opacity:.92;margin-bottom:6px;}
        .hw-tb-desc{gap:10px;}.hw-tb-desc > span:first-child{flex:1;}
        .hw-tb-pct{display:inline-flex;align-items:center;gap:4px;}
        .hw-tb-pct input{width:64px;height:28px;border-radius:7px;border:1px solid rgba(255,255,255,.35);background:#fff;color:#0B1220;text-align:right;padding:0 8px;font-size:13.5px;font-weight:600;}
        .hw-tb-monto{min-width:130px;text-align:right;display:flex;flex-direction:column;align-items:flex-end;line-height:1.25;}
        .hw-tb-monto small{font-size:11.5px;opacity:.8;}
        .hw-tb-total{display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(255,255,255,.3);padding-top:8px;margin-top:4px;}
        .hw-tb-usd{text-align:right;font-size:12.5px;opacity:.88;margin-top:4px;}.hw-tb-usd span{opacity:.7;margin-left:4px;}
        .hw-fac-btns{display:flex;gap:12px;}
        .hw-fac-btns .hw-btn{height:46px;justify-content:center;font-size:15px;font-weight:700;border-radius:11px;}
        .hw-fac-btns .hw-fac-cancel{background:linear-gradient(135deg,#C94A4A,#9E2F2F);}
        .hw-fac-btns .hw-btn:not(.hw-fac-cancel){background:linear-gradient(135deg,#1FA96B,#12804E);}
        .hw-fac-info{background:#fff;border:1px solid var(--line);border-radius:12px;padding:16px 18px;box-shadow:0 1px 3px rgba(16,24,39,0.05);}
        .hw-fac-info-top{display:flex;gap:18px;align-items:center;}
        .hw-fac-qr{background:#EEF1F6;border-radius:8px;padding:6px;flex-shrink:0;}
        .hw-fac-info-txt{font-size:14.5px;line-height:1.75;color:#0B1220;}
        .hw-fac-ley{border-top:1px solid var(--line);margin-top:14px;padding-top:10px;text-align:center;font-size:11.5px;color:#3F4756;line-height:1.5;}
        .hw-fac-ley b{display:block;color:#0B1220;font-size:12px;margin-bottom:3px;}
        .hw-fac-barras{text-align:center;}
        .hw-fac-barras svg{width:100%;height:46px;}
        .hw-fac-barras div{font-family:'IBM Plex Mono',monospace;font-size:11px;letter-spacing:.25em;color:#3F4756;margin-top:4px;}
        .hw-fac-pie{font-size:15px;font-style:italic;font-weight:700;color:#2B3342;line-height:1.6;padding:2px 4px 6px;}
        @media (max-width: 1100px){
          .hw-fac-azul .hw-pro-body{grid-template-columns:1fr;}
          .hw-fac-azul .hw-sec-body.fac-3{grid-template-columns:1fr;}
          .hw-fac-bottom{grid-template-columns:1fr;}
        }
        /* Encabezados y botones principales más grandes, centrados y con mejor presencia */
        .hw-header .hw-btn:not(.small),.hw-modal .hw-btn:not(.small){justify-content:center;text-align:center;padding:12px 24px;min-height:44px;font-size:15px;font-weight:700;letter-spacing:.015em;border-radius:11px;}
        .hw-header .hw-btn:not(.small) svg{width:17px;height:17px;}
        .hw-modal .hw-modal-head,.hw-modal:not(.pro) .hw-modal-head,.hw-modal.pro .hw-modal-head{position:relative;justify-content:center;text-align:center;padding-top:18px;padding-bottom:18px;}
        .hw-modal .hw-modal-title,.hw-modal:not(.pro) .hw-modal-title,.hw-modal.pro .hw-modal-title{font-size:22px;font-weight:700;letter-spacing:.02em;justify-content:center;text-align:center;}
        .hw-modal .hw-modal-head .hw-close{position:absolute;right:16px;top:50%;transform:translateY(-50%);}
        .hw-sec-title{justify-content:center;text-align:center;font-size:13.5px;padding:11px 14px;letter-spacing:.09em;}
        .hw-falta-wrap .hw-input{border-color:#D9453A !important;background:#FFF5F4 !important;}
        .hw-falta{border-color:#D9453A !important;background:#FFF5F4 !important;}
        .hw-items-head{display:grid;grid-template-columns:1fr 70px 100px auto;gap:8px;padding:7px 10px;background:var(--accent-soft);color:var(--accent2);font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;border-radius:8px;margin-bottom:8px;}
        .hw-total-box{display:flex;justify-content:space-between;align-items:center;background:linear-gradient(135deg,#3D5E8C,#5578A8);color:#fff;border-radius:12px;padding:12px 18px;margin:4px 0 12px;border-left:6px solid var(--accent);}
        .hw-total-box .lbl{font-size:12px;letter-spacing:.07em;text-transform:uppercase;opacity:.8;}
        .hw-total-box .val{font-family:'Space Grotesk',sans-serif;font-size:24px;font-weight:700;}
        .hw-close{background:none;border:none;cursor:pointer;color:var(--muted);border-radius:6px;padding:4px;transition:background .15s;}
        .hw-close:hover{background:#F0F1F4;color:var(--ink);}
        .hw-search{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid var(--line);border-radius:9px;padding:8px 12px;width:240px;transition:box-shadow .15s;}
        .hw-search:focus-within{box-shadow:0 0 0 3px var(--accent-soft);border-color:var(--accent);}
        .hw-search input{border:none;outline:none;font-size:13px;width:100%;}
        .hw-ncf-stub{font-family:'IBM Plex Mono',monospace;background:var(--navy);color:#fff;padding:3px 9px;border-radius:6px;font-size:11.5px;letter-spacing:.02em;}
        .hw-empty{padding:40px;text-align:center;color:var(--muted);font-size:13px;}
        .hw-lowstock-row{background:#FFF8F0;}
        .hw-line-item{display:grid;grid-template-columns:1fr 70px 100px auto;gap:8px;margin-bottom:8px;align-items:center;}
        .hw-li-actions{display:flex;gap:4px;align-items:center;}
        .hw-suggest{position:absolute;top:100%;left:0;right:0;z-index:30;background:#fff;border:1px solid var(--line);border-radius:10px;box-shadow:0 6px 18px rgba(16,24,39,0.12);margin-top:2px;max-height:220px;overflow-y:auto;-webkit-overflow-scrolling:touch;}
        .hw-suggest-item{display:flex;justify-content:space-between;gap:8px;padding:8px 12px;cursor:pointer;font-size:13.5px;}
        .hw-suggest-item:hover{background:var(--bg2,#f3f5f8);}
        .hw-suggest-code{font-family:'IBM Plex Mono',monospace;font-size:11.5px;color:var(--muted);}
        .hw-total-row{display:flex;justify-content:space-between;padding:6px 0;font-size:13px;}
        .hw-total-row.grand{font-weight:700;font-size:15px;border-top:1px solid var(--line);margin-top:6px;padding-top:10px;}
        .hw-chip{padding:5px 12px;border-radius:20px;font-size:11.5px;font-weight:600;}
        .hw-legend{display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--muted);}
        .hw-legend-dot{width:8px;height:8px;border-radius:50%;}

        .hw-hero{background:linear-gradient(135deg,var(--navy) 0%, var(--navy2) 100%);border-radius:16px;padding:22px 24px 22px;margin-bottom:22px;position:relative;overflow:hidden;border:2px solid var(--jade);box-shadow:0 0 0 4px rgba(23,122,99,0.12),0 10px 26px rgba(16,24,39,0.18);}
        .hw-hero-top{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:18px;}
        .hw-hero-brand{color:#fff;font-family:'Space Grotesk',sans-serif;font-size:20px;font-weight:700;display:flex;align-items:center;gap:10px;}
        .hw-hero-badge{font-size:11px;background:rgba(255,255,255,0.14);color:#fff;padding:4px 10px;border-radius:20px;font-family:'IBM Plex Mono',monospace;}
        .hw-hero-sub{color:rgba(255,255,255,0.55);font-size:12.5px;margin-top:3px;}
        .hw-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;}
        .hw-banner{grid-column:span var(--span);position:relative;overflow:hidden;min-height:96px;border-radius:14px;background:linear-gradient(120deg,#0b1d46,#12306b 60%,#1a4a9a);border:1px solid rgba(255,255,255,0.10);display:flex;align-items:center;justify-content:space-between;padding:0 28px;gap:18px;}
        .hw-banner::after{content:"";position:absolute;left:0;right:0;bottom:0;height:3px;background:linear-gradient(90deg,#E6B422,#E0791C,#C24F3A,#A6456B,#6B4FB0,#3F6FD1,#0F6E84,#2F9E67);}
        .hw-banner-code{margin:0;font-family:'IBM Plex Mono',Consolas,monospace;font-size:12px;line-height:16px;color:#7b9be0;opacity:.85;white-space:pre;overflow:hidden;}
        .hw-banner-txt{text-align:right;margin-left:auto;}
        .hw-banner-t1{color:#fff;font-family:'Space Grotesk',sans-serif;font-size:20px;font-weight:700;letter-spacing:.03em;}
        .hw-banner-t2{color:#a9c0ee;font-size:12.5px;margin-top:4px;}
        .hw-tile{border:none;border-radius:12px;padding:18px 14px;display:flex;flex-direction:column;align-items:flex-start;gap:14px;cursor:pointer;transition:all .18s ease;text-align:left;}
        .hw-tile:hover{transform:translateY(-3px);filter:brightness(1.08);box-shadow:0 0 0 1px rgba(255,255,255,0.55),0 0 22px rgba(255,255,255,0.45),0 8px 20px rgba(0,0,0,0.3);}
        .hw-tile-icon{width:38px;height:38px;border-radius:10px;background:rgba(255,255,255,0.22);display:flex;align-items:center;justify-content:center;}
        .hw-tile-label{color:#fff;font-weight:600;font-size:13.5px;}
        .hw-quick{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:22px;}
        .hw-quick-row{display:flex;justify-content:space-between;align-items:center;padding:10px 16px;border-bottom:1px solid var(--line);gap:10px;}
        .hw-quick-row:last-child{border-bottom:none;}
        .hw-quick-name{font-weight:600;font-size:13px;}
        .hw-quick-meta{font-size:11.5px;color:var(--muted);margin-top:2px;}
        .hw-quick-icon-btn{width:28px;height:28px;border-radius:7px;border:none;background:var(--bg);color:var(--muted);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;}
        .hw-quick-icon-btn:hover{background:var(--accent-soft);color:var(--accent2);}

        .hw-print-tabs{display:flex;gap:8px;margin-bottom:16px;}
        .hw-print-tab{flex:1;padding:9px;border-radius:9px;border:1.5px solid var(--line);background:#fff;cursor:pointer;font-size:13px;font-weight:600;color:var(--muted);transition:all .15s;}
        .hw-print-tab.active{border-color:var(--accent);color:var(--accent2);background:var(--accent-soft);}
        .hw-paper-wrap{background:#EAEBEF;border-radius:10px;padding:14px;display:flex;justify-content:center;align-items:flex-start;max-height:70vh;overflow-y:auto;}
        .hw-paper-carta{background:#fff;width:100%;max-width:380px;padding:22px 20px;font-size:11.5px;box-shadow:0 4px 16px rgba(16,24,39,0.12);}
        .hw-paper-ticket .hw-paper-total-row.grand{background:#fff;color:#000;border:1.5px solid #000;border-radius:6px;margin-top:6px;padding:4px 6px;}
        .hw-paper-ticket{background:#fff;width:220px;padding:14px 12px;font-family:'IBM Plex Mono',monospace;font-size:10.5px;box-shadow:0 4px 16px rgba(16,24,39,0.12);}
        .hw-paper-h1{font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:14px;}
        .hw-paper-line{border-top:1px dashed #B9BDC7;margin:8px 0;}
        .hw-paper-table td{padding:3px 0;font-size:11px;vertical-align:top;}
        .hw-paper-total-row{display:flex;justify-content:space-between;font-size:11.5px;padding:2px 0;}
        .hw-paper-total-row.grand{font-weight:700;font-size:13px;background:#111;color:#fff;border-radius:8px;margin-top:6px;padding:7px 10px;-webkit-print-color-adjust:exact;print-color-adjust:exact;}

        #hw-print-target{position:absolute;left:-10000px;top:0;pointer-events:none;}
        .hwp-page{width:190mm;box-sizing:border-box;padding:8mm 7mm;font-family:'Inter',system-ui,sans-serif;font-size:12.5px;color:#151A24;background-color:#ffffff;background-image:repeating-linear-gradient(45deg, rgba(16,24,39,0.045) 0, rgba(16,24,39,0.045) 1px, transparent 1px, transparent 15px),repeating-linear-gradient(-45deg, rgba(224,121,28,0.035) 0, rgba(224,121,28,0.035) 1px, transparent 1px, transparent 15px);-webkit-print-color-adjust:exact;print-color-adjust:exact;}
        .hwp-header{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:10px;}
        .hwp-logo{max-height:56px;max-width:100px;object-fit:contain;flex-shrink:0;}
        .hw-paper-logo{max-height:34px;max-width:70px;object-fit:contain;flex-shrink:0;}
        .hw-ticket-logo{max-height:44px;max-width:120px;object-fit:contain;display:block;margin:0 auto 4px;}
        .hw-logo-termico{display:none;}
        .hwp-brand{font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:16.5px;color:#101827;line-height:1.2;white-space:nowrap;}
        .hwp-slogan{font-style:italic;font-size:14.5px;color:#6B7280;margin-top:3px;}
        .hwp-contact{font-size:13.5px;color:#374151;margin-top:3px;}
        .hwp-doctype{text-align:right;flex-shrink:0;}
        .hwp-doctype-label{font-weight:700;font-size:14.5px;color:#E0791C;letter-spacing:.03em;}
        .hwp-doctype-num{font-size:14px;font-weight:600;margin-top:4px;}
        .hwp-doctype-date{font-size:11.5px;color:#6B7280;margin-top:2px;}
        .hwp-rule{border-top:2px solid #101827;margin:6px 0 12px;}
        .hwp-cliente{background:rgba(16,24,39,0.035);border:1px solid rgba(16,24,39,0.08);border-radius:8px;padding:9px 13px;margin-bottom:14px;font-size:12.5px;}
        .hwp-cliente-grid{display:grid;grid-template-columns:1fr 1fr;gap:2px 14px;margin-top:4px;}
        .hwp-cliente-sub{color:#374151;font-size:11.5px;}
        .hwp-table{width:100%;border-collapse:collapse;margin-bottom:14px;}
        .hwp-table thead td{font-weight:700;font-size:11.5px;text-transform:uppercase;letter-spacing:.03em;color:#374151;border-bottom:2px solid #101827;padding:6px 4px;}
        .hwp-table tbody td{font-size:12.5px;padding:7px 4px;border-bottom:1px solid rgba(16,24,39,0.09);}
        .hwp-table tbody tr{page-break-inside:avoid;}
        .hwp-table tbody tr:nth-child(even){background:rgba(16,24,39,0.025);}
        .hwp-bottom{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-bottom:10px;page-break-inside:avoid;}
        .hwp-notes{font-size:11.5px;color:#374151;}
        .hwp-totals{min-width:210px;background:#fff;border:1.5px solid #101827;border-radius:8px;padding:8px 14px;}
        .hwp-total-row{display:flex;justify-content:space-between;font-size:12.5px;padding:2px 0;}
        .hwp-total-row.grand{font-weight:700;font-size:15.5px;background:#111;color:#fff;border-radius:8px;margin-top:6px;padding:8px 10px;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
        .hwp-footer{border-top:1px dashed #B9BDC7;padding-top:10px;page-break-inside:avoid;}
        .hwp-thanks-line{text-align:center;font-style:italic;color:#6B7280;font-size:12.5px;}
        .hwp-footer-row{display:flex;gap:14px;align-items:center;margin-top:8px;}
        .hwp-qr-wrap{display:flex;justify-content:center;margin:0;flex-shrink:0;}
        .hwp-warranty{flex:1;border:1.5px solid #E0791C;border-radius:8px;padding:8px 12px;font-size:10px;line-height:1.45;color:#374151;text-align:left;page-break-inside:avoid;}
        .hwp-warranty b{color:#E0791C;font-weight:800;font-size:13.5px;letter-spacing:.02em;}
        .hwp-footer-text{font-size:9px;color:#9AA1AC;text-align:center;margin-top:6px;}
        .hwp-ticket{width:80mm;box-sizing:border-box;padding:4mm;font-family:'IBM Plex Mono',monospace;font-size:11.5px;color:#151A24;}
        .hwp-ticket .hwp-t-warranty{border-top:1px dashed #B9BDC7;margin-top:6px;padding-top:6px;font-size:8.5px;line-height:1.45;color:#4B5563;text-align:center;}
        .hwp-ticket .hwp-t-h1{font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:15px;text-align:center;}
        .hwp-ticket .hwp-t-line{border-top:1px dashed #B9BDC7;margin:7px 0;}
        .hwp-ticket .hwp-t-total{display:flex;justify-content:space-between;font-size:11.5px;padding:2px 0;}
        .hwp-ticket .hwp-t-total.grand,.hwp-ticket .hwp-t-total.caja{font-weight:700;font-size:13.5px;border:1.5px solid #101827;border-radius:5px;margin:5px 0;padding:3px 6px;}

        @media (max-width: 1440px) {
          .hw-main{padding:20px 22px;}
          .hw-sidebar{width:200px;}
          .hw-title{font-size:19px;}
          .hw-tiles{grid-template-columns:repeat(3,1fr);gap:9px;}
          .hw-tile{padding:14px 10px;gap:10px;}
          .hw-tile-label{font-size:12px;}
        }
        @media (max-width: 1200px) {
          .hw-grid{grid-template-columns:repeat(2,1fr);}
          .hw-quick{grid-template-columns:1fr;}
          .hw-tiles{grid-template-columns:repeat(2,1fr);}
          .hw-banner{grid-column:1/-1;}
        }
        @media (max-width: 1000px) { .hw-banner-code{display:none;} }
        @media (max-width: 900px) {
          .hw-root{flex-direction:column;height:auto;overflow:visible;}
          .hw-sidebar{width:100%;height:auto;position:relative;flex-direction:row;flex-wrap:wrap;padding:8px;}
          .hw-main{height:auto;overflow:visible;}
        }
        .hw-mobile-topbar{display:none;}
        @media (max-width: 640px) {
          .hw-root{height:100vh;overflow:hidden;}
          .hw-mobile-topbar{display:flex;align-items:center;justify-content:space-between;position:fixed;top:0;left:0;right:0;height:52px;background:var(--navy);color:#fff;padding:0 14px;z-index:41;box-shadow:0 2px 8px rgba(0,0,0,0.15);}
          .hw-mobile-topbar-name{font-family:'Space Grotesk',sans-serif;font-weight:600;font-size:14px;}
          .hw-mobile-topbar-sub{font-size:10px;color:rgba(255,255,255,0.5);}
          .hw-sidebar{position:fixed;top:auto;bottom:0;left:0;right:0;width:100%;height:auto;flex-direction:row;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;padding:6px 4px;z-index:42;box-shadow:0 -2px 10px rgba(0,0,0,0.18);-webkit-overflow-scrolling:touch;}
          .hw-brand,.hw-sidebar-foot{display:none;}
          .hw-nav{flex-direction:row;flex:none;width:max-content;min-width:100%;padding:0;gap:2px;justify-content:space-around;}
          .hw-nav-btn{flex-direction:column;gap:3px;font-size:9.5px;padding:7px 10px;white-space:nowrap;border-radius:8px;}
          .hw-nav-btn:hover{transform:none;}
          .hw-nav-ico{width:auto;height:auto;background:none;}
          .hw-nav-btn.colored{box-shadow:none;}
          .hw-main{padding:68px 14px 78px;height:100vh;overflow-y:auto;}
          .hw-header{flex-direction:column;align-items:flex-start;gap:6px;}
          .hw-header .hw-btn{width:100%;justify-content:center;}
          .hw-title{font-size:19px;}
          .hw-grid{grid-template-columns:repeat(2,1fr);gap:9px;}
          .hw-tiles{grid-template-columns:repeat(2,1fr);}
          .hw-quick{grid-template-columns:1fr;gap:12px;}
          .hw-panel{overflow-x:visible;}
          table.hw-table{width:100%;border-collapse:collapse;}
          table.hw-table thead{display:none;}
          table.hw-table, table.hw-table tbody, table.hw-table tr, table.hw-table td{display:block;width:100%;}
          table.hw-table tr{border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-bottom:10px;background:#fff;}
          table.hw-table td{border:none;padding:4px 0;white-space:normal;}
          .hw-t-usuarios td:nth-of-type(1):not(.hw-empty)::before{content:"Correo: ";font-weight:600;color:var(--muted);}
          .hw-t-usuarios td:nth-of-type(2)::before{content:"Módulos: ";font-weight:600;color:var(--muted);display:block;margin-bottom:4px;}
          .hw-t-facrec td:nth-of-type(1):not(.hw-empty)::before{content:"NCF: ";font-weight:600;color:var(--muted);}
          .hw-t-facrec td:nth-of-type(2)::before{content:"Cliente: ";font-weight:600;color:var(--muted);}
          .hw-t-facrec td:nth-of-type(3)::before{content:"Fecha: ";font-weight:600;color:var(--muted);}
          .hw-t-facrec td:nth-of-type(4)::before{content:"Total: ";font-weight:600;color:var(--muted);}
          .hw-t-facrec td:nth-of-type(5)::before{content:"Estado: ";font-weight:600;color:var(--muted);}
          .hw-t-equiporep td:nth-of-type(1):not(.hw-empty)::before{content:"Equipo: ";font-weight:600;color:var(--muted);}
          .hw-t-equiporep td:nth-of-type(2)::before{content:"Estado: ";font-weight:600;color:var(--muted);}
          .hw-t-clientes td:nth-of-type(1):not(.hw-empty)::before{content:"Nombre: ";font-weight:600;color:var(--muted);}
          .hw-t-clientes td:nth-of-type(2)::before{content:"Negocio: ";font-weight:600;color:var(--muted);}
          .hw-t-clientes td:nth-of-type(3)::before{content:"RNC/Cédula: ";font-weight:600;color:var(--muted);}
          .hw-t-clientes td:nth-of-type(4)::before{content:"Teléfono: ";font-weight:600;color:var(--muted);}
          .hw-t-facturas td:nth-of-type(1):not(.hw-empty)::before{content:"NCF: ";font-weight:600;color:var(--muted);}
          .hw-t-facturas td:nth-of-type(2)::before{content:"Cliente: ";font-weight:600;color:var(--muted);}
          .hw-t-facturas td:nth-of-type(3)::before{content:"Fecha: ";font-weight:600;color:var(--muted);}
          .hw-t-facturas td:nth-of-type(4)::before{content:"Método: ";font-weight:600;color:var(--muted);}
          .hw-t-facturas td:nth-of-type(5)::before{content:"Total: ";font-weight:600;color:var(--muted);}
          .hw-t-facturas td:nth-of-type(6)::before{content:"Estado: ";font-weight:600;color:var(--muted);}
          .hw-t-cotizaciones td:nth-of-type(1):not(.hw-empty)::before{content:"No.: ";font-weight:600;color:var(--muted);}
          .hw-t-cotizaciones td:nth-of-type(2)::before{content:"Cliente: ";font-weight:600;color:var(--muted);}
          .hw-t-cotizaciones td:nth-of-type(3)::before{content:"Fecha: ";font-weight:600;color:var(--muted);}
          .hw-t-cotizaciones td:nth-of-type(4)::before{content:"Total: ";font-weight:600;color:var(--muted);}
          .hw-t-cotizaciones td:nth-of-type(5)::before{content:"Estado: ";font-weight:600;color:var(--muted);}
          .hw-t-recepcion td:nth-of-type(1):not(.hw-empty)::before{content:"No.: ";font-weight:600;color:var(--muted);}
          .hw-t-recepcion td:nth-of-type(2)::before{content:"Cliente: ";font-weight:600;color:var(--muted);}
          .hw-t-recepcion td:nth-of-type(3)::before{content:"Equipo: ";font-weight:600;color:var(--muted);}
          .hw-t-recepcion td:nth-of-type(4)::before{content:"Técnico: ";font-weight:600;color:var(--muted);}
          .hw-t-recepcion td:nth-of-type(5)::before{content:"Estado: ";font-weight:600;color:var(--muted);}
          .hw-t-ordenes td:nth-of-type(1):not(.hw-empty)::before{content:"No.: ";font-weight:600;color:var(--muted);}
          .hw-t-ordenes td:nth-of-type(2)::before{content:"Cliente: ";font-weight:600;color:var(--muted);}
          .hw-t-ordenes td:nth-of-type(3)::before{content:"Tipo: ";font-weight:600;color:var(--muted);}
          .hw-t-ordenes td:nth-of-type(4)::before{content:"Técnico: ";font-weight:600;color:var(--muted);}
          .hw-t-ordenes td:nth-of-type(5)::before{content:"Estado: ";font-weight:600;color:var(--muted);}
          .hw-t-inventario td:nth-of-type(1):not(.hw-empty)::before{content:"Producto: ";font-weight:600;color:var(--muted);}
          .hw-t-inventario td:nth-of-type(2)::before{content:"Código: ";font-weight:600;color:var(--muted);}
          .hw-t-inventario td:nth-of-type(3)::before{content:"Categoría: ";font-weight:600;color:var(--muted);}
          .hw-t-inventario td:nth-of-type(4)::before{content:"Costo: ";font-weight:600;color:var(--muted);}
          .hw-t-inventario td:nth-of-type(5)::before{content:"Precio: ";font-weight:600;color:var(--muted);}
          .hw-t-inventario td:nth-of-type(6)::before{content:"Stock: ";font-weight:600;color:var(--muted);}
          .hw-t-cajamov td:nth-of-type(1):not(.hw-empty)::before{content:"Hora: ";font-weight:600;color:var(--muted);}
          .hw-t-cajamov td:nth-of-type(2)::before{content:"Tipo: ";font-weight:600;color:var(--muted);}
          .hw-t-cajamov td:nth-of-type(3)::before{content:"Monto: ";font-weight:600;color:var(--muted);}
          .hw-t-cajamov td:nth-of-type(4)::before{content:"Descripción: ";font-weight:600;color:var(--muted);}
          .hw-t-cajahist td:nth-of-type(1):not(.hw-empty)::before{content:"Fecha: ";font-weight:600;color:var(--muted);}
          .hw-t-cajahist td:nth-of-type(2)::before{content:"Apertura: ";font-weight:600;color:var(--muted);}
          .hw-t-cajahist td:nth-of-type(3)::before{content:"Cierre: ";font-weight:600;color:var(--muted);}
          .hw-t-cajahist td:nth-of-type(4)::before{content:"Esperado: ";font-weight:600;color:var(--muted);}
          .hw-t-cajahist td:nth-of-type(5)::before{content:"Diferencia: ";font-weight:600;color:var(--muted);}
          .hw-t-cajahist td:nth-of-type(6)::before{content:"Estado: ";font-weight:600;color:var(--muted);}
          .hw-t-scanhist td:nth-of-type(1):not(.hw-empty)::before{content:"Producto: ";font-weight:600;color:var(--muted);}
          .hw-t-scanhist td:nth-of-type(2)::before{content:"Código: ";font-weight:600;color:var(--muted);}
          .hw-t-scanhist td:nth-of-type(3)::before{content:"Precio: ";font-weight:600;color:var(--muted);}
          .hw-t-scanhist td:nth-of-type(4)::before{content:"Stock: ";font-weight:600;color:var(--muted);}
          .hw-t-abonospend td:nth-of-type(1):not(.hw-empty)::before{content:"NCF: ";font-weight:600;color:var(--muted);}
          .hw-t-abonospend td:nth-of-type(2)::before{content:"Cliente: ";font-weight:600;color:var(--muted);}
          .hw-t-abonospend td:nth-of-type(3)::before{content:"Total: ";font-weight:600;color:var(--muted);}
          .hw-t-abonospend td:nth-of-type(4)::before{content:"Pagado: ";font-weight:600;color:var(--muted);}
          .hw-t-abonospend td:nth-of-type(5)::before{content:"Pendiente: ";font-weight:600;color:var(--muted);}
          .hw-t-abonoshist td:nth-of-type(1):not(.hw-empty)::before{content:"Fecha: ";font-weight:600;color:var(--muted);}
          .hw-t-abonoshist td:nth-of-type(2)::before{content:"Factura: ";font-weight:600;color:var(--muted);}
          .hw-t-abonoshist td:nth-of-type(3)::before{content:"Monto: ";font-weight:600;color:var(--muted);}
          .hw-t-abonoshist td:nth-of-type(4)::before{content:"Método: ";font-weight:600;color:var(--muted);}
          .hw-t-abonoshist td:nth-of-type(5)::before{content:"Nota: ";font-weight:600;color:var(--muted);}
          .hw-t-topclientes td:nth-of-type(1):not(.hw-empty)::before{content:"Cliente: ";font-weight:600;color:var(--muted);}
          .hw-t-topclientes td:nth-of-type(2)::before{content:"Total comprado: ";font-weight:600;color:var(--muted);}
          .hw-modal-overlay{padding:10px;align-items:flex-end;}
          .hw-modal{max-width:100%;max-height:92vh;border-radius:14px 14px 0 0;}
          .hw-btn.small{padding:8px 12px;font-size:12.5px;}
          .hw-line-item{
            display:grid;
            grid-template-columns:1fr 1fr;
            grid-template-areas:"nombre nombre" "cant precio" "actions actions";
            gap:6px;
            padding:10px;
            border:1px solid var(--line);
            border-radius:10px;
            margin-bottom:10px;
          }
          .hw-li-nombre{grid-area:nombre;font-size:16px;padding:10px 12px;}
          .hw-li-cant{grid-area:cant;font-size:16px;padding:10px 12px;}
          .hw-li-precio{grid-area:precio;font-size:16px;padding:10px 12px;}
          .hw-li-actions{grid-area:actions;justify-content:flex-end;gap:10px;}
          .hw-li-actions .hw-close{padding:8px;background:var(--bg);border-radius:8px;}
          .hw-suggest{max-height:45vh;}
          .hw-suggest-item{padding:12px 14px;font-size:14.5px;}
        }
        @media print {
          body > *:not(#hw-print-target):not(#hw-label-print-target) { display: none !important; }
          #hw-print-target { position: static !important; left: auto !important; display: block !important; }
          #hw-label-print-target { position: static !important; left: auto !important; display: block !important; }
          /* Impresoras térmicas de tickets: todo en negro puro, letra Arial en negrita y sin grises
             (los grises se imprimen como puntitos y se ven borrosos). Ancho = área imprimible real de la POS-80. */
          .hwp-ticket { width: 66mm !important; max-width: 66mm !important; overflow-wrap: anywhere; padding: 0 0 2mm 0 !important; margin: 0 auto !important; font-family: Arial, Helvetica, sans-serif !important; font-weight: 700 !important; font-size: 12.5px !important; line-height: 1.3 !important; color: #000 !important; -webkit-font-smoothing: none; }
          .hwp-ticket * { color: #000 !important; font-weight: 700 !important; }
          .hwp-ticket .hwp-t-h1 { font-size: 17px !important; font-weight: 800 !important; }
          .hwp-ticket .hwp-t-line { border-top: 1px dashed #000 !important; }
          .hwp-ticket .hwp-t-total { font-size: 12.5px !important; }
          .hwp-ticket .hwp-t-total.grand { font-size: 15px !important; font-weight: 800 !important; border: 2px solid #000 !important; border-radius: 4px !important; margin: 5px 0 !important; padding: 3px 5px !important; }
          .hwp-ticket .hwp-t-total.caja { font-size: 13px !important; border: 2px solid #000 !important; border-radius: 4px !important; margin: 5px 0 !important; padding: 3px 5px !important; }
          .hwp-ticket .hwp-t-warranty { font-size: 10.5px !important; line-height: 1.35 !important; border-top: 1px dashed #000 !important; }
          .hwp-ticket .hwp-t-total span:last-child { white-space: nowrap; flex-shrink: 0; margin-left: 6px; }
          .hwp-ticket .hw-logo-termico { display: block !important; width: auto !important; height: auto !important; max-width: 62mm !important; max-height: 30mm !important; margin: 0 auto 2mm !important; }
          .hwp-ticket .hw-logo-termico + .hw-logo-pantalla { display: none !important; }
          .hwp-ticket .hw-logo-pantalla { max-width: 56mm !important; max-height: 24mm !important; }
        }
        #hw-label-print-target{position:absolute;left:-10000px;top:0;pointer-events:none;}
        .hw-etiqueta-print-item{width:2in;box-sizing:border-box;padding:8px;page-break-after:always;break-after:page;}

        /* ===== Tema blanco y azul (corporativo) ===== */
        .hw-card-accion{background:#fff;border:1px dashed #9DB8EE;box-shadow:none;transition:background .15s,border-color .15s;}
        .hw-card-accion:hover{background:#F3F7FE;border-color:#1D4ED8;border-style:solid;}
        .hw-title,.hw-modal-title,.hw-brand-name,.hw-kpi-value{font-family:inherit;}
        .hw-sidebar{background:#FFFFFF;color:#374151;border-right:1px solid #E5E7EB;}
        .hw-brand{border-bottom:1px solid #E5E7EB;}
        .hw-brand-name{color:#111827;font-weight:700;font-size:15px;}
        .hw-brand-sub{color:#6B7280;}
        .hw-nav-btn,.hw-nav-btn.colored{background:transparent;border:1px solid transparent;color:#374151;font-weight:500;}
        .hw-nav-btn:hover,.hw-nav-btn.colored:hover{background:#F3F6FC;color:#1D4ED8;border-color:#D5E1F7;}
        .hw-nav-ico{background:#EAF1FB;border:none;}
        .hw-nav-ico svg{stroke:#1D4ED8 !important;}
        .hw-nav-btn.active,.hw-nav-btn.colored.active{background:#EAF1FB;border-color:#BCD1F5;color:#1D4ED8;font-weight:700;}
        .hw-nav-btn.active .hw-nav-ico{background:#1D4ED8;}
        .hw-nav-btn.active .hw-nav-ico svg{stroke:#FFFFFF !important;}
        .hw-sidebar-foot{color:#6B7280;border-top:1px solid #E5E7EB;}
        .hw-sidebar::-webkit-scrollbar-thumb{background:rgba(17,24,39,0.18);}
        .hw-hero{background:transparent;border:none;box-shadow:none;padding:0;overflow:visible;}
        .hw-tile{background:#FFFFFF !important;border:1px solid #E5E7EB;box-shadow:0 1px 2px rgba(16,24,39,0.04);}
        .hw-tile:hover{transform:translateY(-2px);filter:none;border-color:#1D4ED8;box-shadow:0 6px 16px rgba(29,78,216,0.12);}
        .hw-tile-icon{background:#EAF1FB;}
        .hw-tile-icon svg{stroke:#1D4ED8 !important;}
        .hw-tile-label{color:#111827;}
        .hw-btn{background:#1D4ED8;box-shadow:none;}
        .hw-btn:hover{background:#1E40AF;box-shadow:0 4px 12px rgba(29,78,216,0.28);}
        .hw-btn.ghost{background:#fff;}
        .hw-btn.ghost:hover{background:#F3F6FC;}
        .hw-btn.soft-green,.hw-btn.soft-red,.hw-btn.soft-blue,.hw-btn.soft-purple,.hw-btn.soft-jade{box-shadow:none;}
        .hw-modal:not(.pro) .hw-modal-head,.hw-modal.pro .hw-modal-head{background:linear-gradient(135deg,#0A1E45,#1B4AA0);box-shadow:none;}
        .hw-sec-title{background:linear-gradient(135deg,#143A7A,#2A5BB5);border-bottom:3px solid #4A90FF;}
        .hw-total-box{background:linear-gradient(160deg,#0F2D63,#1B4AA0);border-left:6px solid #4A90FF;}
      `}</style>

      <div className="hw-mobile-topbar">
        <div>
          <div className="hw-mobile-topbar-name">{negocio.nombre}</div>
          <div className="hw-mobile-topbar-sub">{negocio.eslogan || "Sistema de facturación"}</div>
        </div>
        <button
          onClick={() => supabase.auth.signOut()}
          title="Cerrar sesión"
          aria-label="Cerrar sesión"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            background: "rgba(255,255,255,0.08)",
            border: "1px solid rgba(255,255,255,0.18)",
            color: "#fff",
            borderRadius: 8,
            padding: "7px 10px",
            fontSize: 11.5,
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          <LogOut size={15} />
          Salir
        </button>
      </div>

      <aside className="hw-sidebar">
        <div className="hw-brand">
          <div className="hw-brand-name">{/e\.?i\.?r\.?l/i.test(negocio.nombre || "") ? negocio.nombre : `${negocio.nombre} EIRL`}</div>
          <div className="hw-brand-sub">HENRIQUEZ SYSTEMS SUITE<br />Sistema de Facturación &amp; Gestión</div>
        </div>
        <nav className="hw-nav">
          {NAV.filter((n) => puedeVer(n.id)).map((n) => (
            <button key={n.id} className={"hw-nav-btn" + (tab === n.id ? " active" : "") + (n.id !== "dashboard" ? " colored" : "")} onClick={() => setTab(n.id)}>
              <span className="hw-nav-ico"><n.icon size={17} color={NAV_COLORES[n.id] || "#8CC4FF"} strokeWidth={2} /></span><span className="hw-nav-txt">{n.label}</span>
              {n.id === "agenda" && agendaPendHoy > 0 && <span style={{ marginLeft: "auto", background: "#DC2626", color: "#fff", borderRadius: 10, padding: "0 7px", fontSize: 11, fontWeight: 700, lineHeight: "18px" }}>{agendaPendHoy}</span>}
            </button>
          ))}
        </nav>
        <div className="hw-sidebar-foot">
          {negocio.direccion}<br />
          {negocio.telefono}<br />
          <button onClick={() => supabase.auth.signOut()} style={{ marginTop: 8, background: "none", border: "1px solid rgba(255,255,255,0.15)", color: "rgba(255,255,255,0.7)", borderRadius: 7, padding: "4px 9px", fontSize: 11, cursor: "pointer" }}>Cerrar sesión</button>
          <div style={{ marginTop: 10, fontSize: 10, color: "rgba(255,255,255,0.3)" }}>HENRIQUEZ SYSTEMS SUITE - SISTEMA DE FACTURACIÓN Y GESTIÓN · © {new Date().getFullYear()} Ing. Henríquez</div>
        </div>
      </aside>

      <main className="hw-main" style={(() => { const t = TILES.find((x) => x.id === tab); return t ? { "--accent": t.from, "--accent2": t.to, "--accent-soft": `color-mix(in srgb, ${t.from} 16%, white)` } : undefined; })()}>
        <div style={{ display: tab === "dashboard" ? "block" : "none" }}>
          <Dashboard clientes={clientes} facturas={facturas} cotizaciones={cotizaciones} productos={productos} recepciones={recepciones} ordenes={ordenes} setTab={setTab} puedeVer={puedeVer} negocio={negocio} agenda={agenda} />
        </div>
        <div style={{ display: tab === "clientes" ? "block" : "none" }}>
          <Clientes clientes={clientes} setClientes={setClientes} facturas={facturas} />
        </div>
        <div style={{ display: tab === "facturacion" ? "block" : "none" }}>
          <Facturacion facturas={facturas} setFacturas={setFacturas} clientes={clientes} productos={productos} setProductos={setProductos} negocio={negocio} miEmail={miEmail}
            cuentasBancarias={cuentasBancarias} movimientosBancarios={movimientosBancarios} setMovimientosBancarios={setMovimientosBancarios}
            abonosPagos={abonosPagos} setAbonosPagos={setAbonosPagos} />
        </div>
        <div style={{ display: tab === "cotizaciones" ? "block" : "none" }}>
          <Cotizaciones cotizaciones={cotizaciones} setCotizaciones={setCotizaciones} clientes={clientes} productos={productos} setProductos={setProductos} setFacturas={setFacturas} setTab={setTab} negocio={negocio} miEmail={miEmail} />
        </div>
        <div style={{ display: tab === "agenda" ? "block" : "none" }}>
          <Agenda agenda={agenda} setAgenda={setAgenda} clientes={clientes} negocio={negocio} />
        </div>
        <div style={{ display: tab === "recepcion" ? "block" : "none" }}>
          <RecepcionEquipos recepciones={recepciones} setRecepciones={setRecepciones} clientes={clientes} />
        </div>
        <div style={{ display: tab === "ordenes" ? "block" : "none" }}>
          <OrdenesTrabajo ordenes={ordenes} setOrdenes={setOrdenes} clientes={clientes} />
        </div>
        <div style={{ display: tab === "inventario" ? "block" : "none" }}>
          <Inventario productos={productos} setProductos={setProductos} />
        </div>
        <div style={{ display: tab === "compras" ? "block" : "none" }}>
          <Compras compras={compras} setCompras={setCompras} productos={productos} setProductos={setProductos} />
        </div>
        <div style={{ display: tab === "gastos" ? "block" : "none" }}>
          <Gastos gastos={gastos} setGastos={setGastos} cuentasBancarias={cuentasBancarias} movimientosBancarios={movimientosBancarios} setMovimientosBancarios={setMovimientosBancarios} />
        </div>
        <div style={{ display: tab === "nomina" ? "block" : "none" }}>
          <Nomina empleados={empleados} setEmpleados={setEmpleados} pagosNomina={pagosNomina} setPagosNomina={setPagosNomina} registroHoras={registroHoras} setRegistroHoras={setRegistroHoras} recargarHoras={recargarHoras} ausencias={ausencias} setAusencias={setAusencias} negocio={negocio} cuentasBancarias={cuentasBancarias} movimientosBancarios={movimientosBancarios} setMovimientosBancarios={setMovimientosBancarios} />
        </div>
        <div style={{ display: tab === "reportes" ? "block" : "none" }}><Reportes facturas={facturas} abonosPagos={abonosPagos} productos={productos} compras={compras} gastos={gastos} pagosNomina={pagosNomina} negocio={negocio} /></div>
        <div style={{ display: tab === "usuarios" ? "block" : "none" }}>{esAdmin ? <UsuariosAdmin permisos={permisos} setPermisos={setPermisos} miEmail={miEmail} /> : <Proximamente titulo="Usuarios" />}</div>
        <div style={{ display: tab === "codigobarras" ? "block" : "none" }}><CodigoBarras productos={productos} /></div>
        <div style={{ display: tab === "abonos" ? "block" : "none" }}><Abonos facturas={facturas} setFacturas={setFacturas} abonosPagos={abonosPagos} setAbonosPagos={setAbonosPagos}
          cuentasBancarias={cuentasBancarias} movimientosBancarios={movimientosBancarios} setMovimientosBancarios={setMovimientosBancarios} /></div>
        <div style={{ display: tab === "graficas" ? "block" : "none" }}><Graficas facturas={facturas} cotizaciones={cotizaciones} productos={productos} /></div>
        <div style={{ display: tab === "caja" ? "block" : "none" }}><Caja sesiones={cajaSesiones} setSesiones={setCajaSesiones} movimientos={cajaMovimientos} setMovimientos={setCajaMovimientos} facturas={facturas} miEmail={miEmail} /></div>
        <div style={{ display: tab === "bancos" ? "block" : "none" }}><Bancos cuentas={cuentasBancarias} setCuentas={setCuentasBancarias} movimientos={movimientosBancarios} setMovimientos={setMovimientosBancarios} /></div>
        <div style={{ display: tab === "ajustes" ? "block" : "none" }}>
          <Ajustes
            negocioConfig={negocioConfig} setNegocioConfig={setNegocioConfig} esAdmin={esAdmin} miEmail={miEmail}
            setClientes={setClientes} setFacturas={setFacturas} setCotizaciones={setCotizaciones}
            setProductos={setProductos} setCompras={setCompras} setGastos={setGastos} setRecepciones={setRecepciones}
            setOrdenes={setOrdenes} setCajaSesiones={setCajaSesiones} setCajaMovimientos={setCajaMovimientos}
            setAbonosPagos={setAbonosPagos}
            clientes={clientes} facturas={facturas} cotizaciones={cotizaciones} productos={productos}
            compras={compras} gastos={gastos} recepciones={recepciones} ordenes={ordenes} permisos={permisos}
            cajaSesiones={cajaSesiones} cajaMovimientos={cajaMovimientos} abonosPagos={abonosPagos}
            cuentasBancarias={cuentasBancarias} movimientosBancarios={movimientosBancarios}
          />
        </div>
        <div style={{ display: tab === "chatsoporte" ? "block" : "none" }}><ChatSoporte negocio={negocio} /></div>
      </main>
    </div>
  );
}

function calcTotal(items, aplicaItbis = true) {
  const sub = items.reduce((s, i) => s + i.cantidad * i.precio, 0);
  const itbis = aplicaItbis ? sub * ITBIS : 0;
  return { sub, itbis, total: sub + itbis };
}

const CAT_COLORS = { "Cámaras": "#3F6FD1", "Acceso": "#0F6E84", "Motores": "#E0791C", "Cerco eléctrico": "#C24F3A", "Solar": "#2F9E67", "Electrodomésticos": "#A6456B", "Eléctricos": "#B08D2B", "Redes y cableado": "#4A6FA1", "Desarrollo / Software": "#6B4FB0", "Computación / Soporte técnico": "#2A8F9E", "Herramientas": "#6E6E6E", "Servicio de instalación y configuración": "#3F8F5C", "Servicios": "#8B5FBF", "Materiales ferreteros": "#8D5A3B", "Barra de paso": "#D8453F", "Controles de acceso": "#0B7285", "Servidores": "#364FC7", "Accesorios de cámaras analógicas": "#2B8A3E", "Accesorios cámaras IP": "#1971C2", "Accesorios cámaras PTZ": "#9C36B5", "Gabinetes servidores": "#495057", "Accesorios de telefonía": "#E8590C", "Otro": "#8B93A1" };

function categoriaDe(nombre, productos) {
  const p = productos.find((p) => p.nombre === nombre);
  if (p) return p.categoria;
  return "Servicios";
}

const TILES = [
  { id: "clientes", label: "Clientes", icon: Users, from: "#4E7CE0", to: "#3457B2" },
  { id: "inventario", label: "Inventario", icon: Package, from: "#66BB3A", to: "#3F8A1E" },
  { id: "facturacion", label: "Facturación", icon: FileText, from: "#D83B3B", to: "#A52626" },
  { id: "cotizaciones", label: "Cotizaciones", icon: ClipboardList, from: "#E6B422", to: "#B88A0C" },
  { id: "agenda", label: "Agenda", icon: Clock, from: "#0EA5E9", to: "#0369A1" },
  { id: "recepcion", label: "Recepción\nequipos", icon: Wrench, from: "#8B5CF6", to: "#6D3FD1" },
  { id: "ordenes", label: "Órdenes de\ntrabajo", icon: Hammer, from: "#14B8A6", to: "#0D8577" },
  { id: "compras", label: "Compras a\nsuplidores", icon: ShoppingCart, from: "#8D5A3B", to: "#65402A" },
  { id: "gastos", label: "Gastos", icon: Wallet, from: "#C026D3", to: "#86198F" },
  { id: "nomina", label: "Nómina", icon: Briefcase, from: "#06B6D4", to: "#0891B2" },
  { id: "reportes", label: "Reportes", icon: BarChart3, from: "#38A3F0", to: "#1F78C0" },
  { id: "usuarios", label: "Usuarios", icon: UserCog, from: "#5B7083", to: "#3E4F5E" },
  { id: "codigobarras", label: "Código de\nbarras · Consulta", icon: Barcode, from: "#1F2937", to: "#0F1520" },
  { id: "abonos", label: "Abonos", icon: Coins, from: "#9A9A2E", to: "#6E6E14" },
  { id: "graficas", label: "Gráficas", icon: LineChart, from: "#F97362", to: "#D14A38" },
  { id: "caja", label: "Caja", icon: Banknote, from: "#10B981", to: "#047857" },
  { id: "bancos", label: "Bancos", icon: Landmark, from: "#5B5BD6", to: "#3E3EA8" },
  { id: "ajustes", label: "Ajustes", icon: Settings, from: "#9CA3AF", to: "#6B7280" },
  { id: "chatsoporte", label: "Chat\nsoporte", icon: Headphones, from: "#EC4899", to: "#BE185D" },
];

function Dashboard({ clientes, facturas, cotizaciones, productos, recepciones, ordenes, setTab, puedeVer, negocio, agenda = [] }) {
  const [, setTickAg] = useState(0);
  useEffect(() => { const t = setInterval(() => setTickAg((x) => x + 1), 60000); return () => clearInterval(t); }, []);
  const hoyAg = hoyLocal();
  const ahoraMin = new Date().getHours() * 60 + new Date().getMinutes();
  const minDe = (h) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(h || "")); return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null; };
  const agendaHoyPend = agenda.filter((c) => c.fecha === hoyAg && c.estado !== "Cumplido").sort((a, b) => String(a.hora || "99:99").localeCompare(String(b.hora || "99:99")));
  const agendaAtrasados = agenda.filter((c) => c.fecha < hoyAg && c.estado !== "Cumplido").length;
  const agendaManana = agenda.filter((c) => c.fecha === sumarDiasAg(hoyAg, 1) && c.estado !== "Cumplido").length;
  const [qc, setQc] = useState("");
  const [qa, setQa] = useState("");
  const mesFacturas = facturas.length;
  const ingresos = facturas.reduce((s, f) => s + calcTotal(f.items, f.aplicaItbis).total, 0);
  const pendientesCotiz = cotizaciones.filter((c) => c.estado === "Pendiente").length;
  const stockBajo = productos.filter((p) => p.stock <= p.minimo);

  const trendData = useMemo(() => {
    const byDate = {};
    facturas.forEach((f) => {
      const t = calcTotal(f.items, f.aplicaItbis).total;
      byDate[f.fecha] = (byDate[f.fecha] || 0) + t;
    });
    return Object.entries(byDate).sort(([a], [b]) => a.localeCompare(b)).map(([fecha, total]) => ({
      fecha: fecha.slice(5).split("-").reverse().join("/"), total,
    }));
  }, [facturas]);

  const catData = useMemo(() => {
    const byCat = {};
    facturas.forEach((f) => f.items.forEach((it) => {
      const cat = categoriaDe(it.nombre, productos);
      byCat[cat] = (byCat[cat] || 0) + it.cantidad * it.precio;
    }));
    return Object.entries(byCat).map(([categoria, total]) => ({ categoria, total })).sort((a, b) => b.total - a.total);
  }, [facturas, productos]);

  const clientesFiltrados = clientes.filter((c) => (c.nombre + c.negocio).toLowerCase().includes(qc.toLowerCase())).slice(0, 4);
  const productosFiltrados = productos.filter((p) => p.nombre.toLowerCase().includes(qa.toLowerCase())).slice(0, 5);

  return (
    <div>
      {puedeVer("agenda") && (agendaHoyPend.length > 0 || agendaAtrasados > 0) && (
        <div style={{ background: "#FFF4E5", border: "2px solid #E0791C", borderRadius: 12, padding: "12px 14px", margin: "0 0 14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 10, flexWrap: "wrap" }}>
            <div style={{ fontWeight: 700, color: "#8A4B08", fontSize: 14 }}>Agenda de hoy · {fmtFecha(hoyAg)}</div>
            <div style={{ fontSize: 12, color: "#8A4B08" }}>{agendaHoyPend.length} {agendaHoyPend.length === 1 ? "compromiso pendiente" : "compromisos pendientes"}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {agendaHoyPend.map((c) => {
              const pasada = minDe(c.hora) !== null && minDe(c.hora) < ahoraMin;
              return (
                <div key={c.id} onClick={() => setTab("agenda")} style={{ display: "flex", justifyContent: "space-between", gap: 10, background: "#fff", borderRadius: 8, padding: "7px 10px", cursor: "pointer", fontSize: 13 }}>
                  <span><b>{c.hora ? fmtHora12(c.hora) : "Sin hora"}</b> · {c.titulo} · {c.clienteNombre}</span>
                  <span style={{ color: pasada ? "#C0392B" : "#B45309", fontWeight: 600, whiteSpace: "nowrap" }}>{pasada ? "Ya pasó la hora" : "Pendiente"}</span>
                </div>
              );
            })}
          </div>
          <div style={{ fontSize: 12, color: "#8A4B08", marginTop: 8 }}>
            {agendaAtrasados > 0 && <span style={{ color: "#C0392B", fontWeight: 700 }}>{agendaAtrasados} {agendaAtrasados === 1 ? "atrasado" : "atrasados"} sin marcar · </span>}
            {agendaManana > 0 ? "Mañana: " + agendaManana + (agendaManana === 1 ? " compromiso" : " compromisos") + " · " : ""}
            <u style={{ cursor: "pointer" }} onClick={() => setTab("agenda")}>Ver agenda completa</u>
          </div>
        </div>
      )}

      <div className="hw-hero">
        <div className="hw-tiles">
          {TILES.filter((t) => puedeVer(t.id)).map((t) => (
            <button key={t.id} className="hw-tile" style={{ background: `linear-gradient(135deg, ${t.from}, ${t.to})` }} onClick={() => setTab(t.id)}>
              <div className="hw-tile-icon"><t.icon size={19} color="#fff" /></div>
              <div className="hw-tile-label" style={{ whiteSpace: "pre-line" }}>{t.label}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="hw-quick">
        <div className="hw-panel">
          <div className="hw-panel-head">
            <div className="hw-panel-title">Consulta rápida de clientes</div>
          </div>
          <div style={{ padding: "10px 16px" }}>
            <div className="hw-search" style={{ width: "100%" }}>
              <Search size={13} color="var(--muted)" />
              <input placeholder="Buscar nombre, negocio, RNC..." value={qc} onChange={(e) => setQc(e.target.value)} />
            </div>
          </div>
          <div>
            {clientesFiltrados.map((c) => (
              <div className="hw-quick-row" key={c.id}>
                <div>
                  <div className="hw-quick-name">{c.nombre}{c.negocio ? <span style={{ color: "var(--muted)", fontWeight: 400 }}> · {c.negocio}</span> : ""}</div>
                  <div className="hw-quick-meta">{c.rnc || c.telefono || "Sin RNC registrado"}</div>
                </div>
                <button className="hw-quick-icon-btn" onClick={() => setTab("clientes")}><ArrowRight size={14} /></button>
              </div>
            ))}
            {clientesFiltrados.length === 0 && <div className="hw-empty">Sin resultados</div>}
          </div>
        </div>

        <div className="hw-panel">
          <div className="hw-panel-head">
            <div className="hw-panel-title">Consulta rápida de artículos</div>
          </div>
          <div style={{ padding: "10px 16px" }}>
            <div className="hw-search" style={{ width: "100%" }}>
              <Search size={13} color="var(--muted)" />
              <input placeholder="Buscar producto..." value={qa} onChange={(e) => setQa(e.target.value)} />
            </div>
          </div>
          <div>
            {productosFiltrados.map((p) => (
              <div className="hw-quick-row" key={p.id}>
                <div>
                  <div className="hw-quick-name">{p.nombre}</div>
                  <div className="hw-quick-meta">{p.categoria} · stock {p.stock}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{money(p.precio)}</span>
                  <button className="hw-quick-icon-btn" onClick={() => setTab("inventario")}><Edit2 size={13} /></button>
                </div>
              </div>
            ))}
            {productosFiltrados.length === 0 && <div className="hw-empty">Sin resultados</div>}
          </div>
        </div>
      </div>

      <div className="hw-grid">
        <div className="hw-card">
          <div className="hw-kpi-top">
            <div className="hw-kpi-icon" style={{ background: "var(--accent-soft)" }}><FileText size={17} color="var(--accent2)" /></div>
          </div>
          <div className="hw-kpi-label">Facturas este mes</div>
          <div className="hw-kpi-value">{mesFacturas}</div>
        </div>
        <div className="hw-card">
          <div className="hw-kpi-top">
            <div className="hw-kpi-icon" style={{ background: "var(--green-soft)" }}><Wallet size={17} color="var(--green)" /></div>
          </div>
          <div className="hw-kpi-label">Ingresos facturados</div>
          <div className="hw-kpi-value" style={{ color: "var(--green)" }}>{money(ingresos)}</div>
        </div>
        <div className="hw-card">
          <div className="hw-kpi-top">
            <div className="hw-kpi-icon" style={{ background: "var(--blue-soft)" }}><Clock size={17} color="var(--blue)" /></div>
          </div>
          <div className="hw-kpi-label">Cotizaciones pendientes</div>
          <div className="hw-kpi-value">{pendientesCotiz}</div>
        </div>
        <div className="hw-card">
          <div className="hw-kpi-top">
            <div className="hw-kpi-icon" style={{ background: "var(--red-soft)" }}><ShieldAlert size={17} color="var(--red)" /></div>
          </div>
          <div className="hw-kpi-label">Productos con stock bajo</div>
          <div className="hw-kpi-value" style={{ color: stockBajo.length ? "var(--red)" : "var(--ink)" }}>{stockBajo.length}</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 16, marginBottom: 16 }}>
        <div className="hw-panel">
          <div className="hw-panel-head">
            <div className="hw-panel-title">Ingresos recientes</div>
            <div className="hw-legend"><span className="hw-legend-dot" style={{ background: "var(--accent)" }} /> Total facturado por día</div>
          </div>
          <div style={{ padding: "14px 10px 4px" }}>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={trendData} margin={{ top: 4, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="hwGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#E0791C" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#E0791C" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#EDEEF2" />
                <XAxis dataKey="fecha" tickFormatter={(v) => String(v).length >= 10 ? fmtFecha(v).slice(0, 5) : v} tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} tickFormatter={moneyShort} width={44} />
                <Tooltip formatter={(v) => money(v)} contentStyle={{ borderRadius: 10, border: "1px solid #E7E9EF", fontSize: 12 }} />
                <Area type="monotone" dataKey="total" stroke="#E0791C" strokeWidth={2.5} fill="url(#hwGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="hw-panel">
          <div className="hw-panel-head"><div className="hw-panel-title">Ingresos por línea de negocio</div></div>
          <div style={{ padding: "14px 12px 4px" }}>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={catData} layout="vertical" margin={{ top: 4, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 5" horizontal={false} stroke="#EDEEF2" />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} tickFormatter={moneyShort} />
                <YAxis type="category" dataKey="categoria" tick={{ fontSize: 11.5, fill: "#151A24" }} axisLine={false} tickLine={false} width={90} />
                <Tooltip formatter={(v) => money(v)} contentStyle={{ borderRadius: 10, border: "1px solid #E7E9EF", fontSize: 12 }} />
                <Bar dataKey="total" radius={[0, 6, 6, 0]}>
                  {catData.map((d, i) => <Cell key={i} fill={CAT_COLORS[d.categoria] || "#8B93A1"} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 16 }}>
        <div className="hw-panel">
          <div className="hw-panel-head"><div className="hw-panel-title">Últimas facturas</div></div>
          <table className="hw-table hw-t-facrec">
            <thead><tr><th>NCF</th><th>Cliente</th><th>Fecha</th><th>Total</th><th>Estado</th></tr></thead>
            <tbody>
              {facturas.slice(-5).reverse().map((f) => {
                const { total } = calcTotal(f.items, f.aplicaItbis);
                return (
                  <tr key={f.id}>
                    <td><span className="hw-ncf-stub">{f.ncf}</span></td>
                    <td>{f.clienteNombre}</td>
                    <td>{fmtFecha(f.fecha)}</td>
                    <td>{money(total)}</td>
                    <td><EstadoBadge estado={f.estado} /></td>
                  </tr>
                );
              })}
              {facturas.length === 0 && <tr><td colSpan={5} className="hw-empty">Sin facturas todavía</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="hw-panel">
          <div className="hw-panel-head"><div className="hw-panel-title">Equipos en taller</div></div>
          <table className="hw-table hw-t-equiporep">
            <thead><tr><th>Equipo</th><th>Estado</th></tr></thead>
            <tbody>
              {recepciones.slice(-5).reverse().map((r) => (
                <tr key={r.id}><td>{r.tipo}<div className="hw-quick-meta">{r.clienteNombre}</div></td><td><EstadoBadge estado={r.estado} /></td></tr>
              ))}
              {recepciones.length === 0 && <tr><td colSpan={2} className="hw-empty">No hay equipos en recepción</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function EstadoBadge({ estado }) {
  const map = {
    Pagada: "green", Abonada: "amber", Pendiente: "amber", Anulada: "red", Aprobada: "green", Rechazada: "red", Recibida: "blue",
    Recibido: "grey", "En diagnóstico": "blue", "En reparación": "amber", "Esperando repuesto": "red", Listo: "green", Entregado: "grey",
    Cumplido: "green", Agendada: "blue", "En proceso": "amber", "Esperando materiales": "red", Completada: "green", Facturada: "grey",
  };
  return <span className={"hw-badge " + (map[estado] || "grey")}>{estado}</span>;
}

function Clientes({ clientes, setClientes, facturas }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [editId, setEditId] = useState(null);
  const FORM_VACIO = { nombre: "", negocio: "", rnc: "", telefono: "", correo: "", direccion: "", nota: "" };
  const [form, setForm] = useState(FORM_VACIO);

  const filtered = clientes.filter((c) => ((c.nombre || "") + (c.negocio || "")).toLowerCase().includes(q.toLowerCase()));

  function abrirNuevo() { setEditId(null); setForm(FORM_VACIO); setOpen(true); }
  function abrirEditar(c) {
    setEditId(c.id);
    setForm({ nombre: c.nombre || "", negocio: c.negocio || "", rnc: c.rnc || "", telefono: c.telefono || "", correo: c.correo || "", direccion: c.direccion || "", nota: c.nota || "" });
    setOpen(true);
  }
  function cerrarModal() { setOpen(false); setEditId(null); setForm(FORM_VACIO); }

  function eliminarCliente(c) {
    const nFact = facturas.filter((f) => f.clienteId === c.id || f.clienteNombre === c.nombre).length;
    const aviso = nFact > 0 ? `\n\nEste cliente tiene ${nFact} factura(s). Las facturas NO se borran, se quedan con su nombre.` : "";
    if (!window.confirm(`¿Eliminar al cliente ${c.nombre}${c.negocio ? " (" + c.negocio + ")" : ""}?\n\nEsta acción no se puede deshacer.${aviso}`)) return;
    setClientes(clientes.filter((x) => x.id !== c.id));
    if (selected && selected.id === c.id) setSelected(null);
  }

  function guardar() {
    if (!form.nombre.trim()) return;
    if (editId) {
      setClientes(clientes.map((c) => (c.id === editId ? { ...c, ...form } : c)));
      if (selected && selected.id === editId) setSelected({ ...selected, ...form });
    } else {
      setClientes([...clientes, { id: uid(), ...form }]);
    }
    cerrarModal();
  }

  const historial = selected ? facturas.filter((f) => f.clienteId === selected.id || f.clienteNombre === selected.nombre) : [];

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Clientes</div><div className="hw-sub">{clientes.length} clientes registrados</div></div>
        <button className="hw-btn" onClick={abrirNuevo}><Plus size={15} /> Nuevo cliente</button>
      </div>

      <div className="hw-search" style={{ marginBottom: 14 }}>
        <Search size={14} color="var(--muted)" />
        <input placeholder="Buscar por nombre o negocio..." value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: selected ? "1.3fr 1fr" : "1fr", gap: 16 }}>
        <div className="hw-panel">
          <table className="hw-table hw-t-clientes">
            <thead><tr><th>Nombre</th><th>Negocio</th><th>RNC/Cédula</th><th>Teléfono</th><th></th></tr></thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id} style={{ cursor: "pointer" }} onClick={() => setSelected(c)}>
                  <td>{c.nombre}</td>
                  <td>{c.negocio || "—"}</td>
                  <td className="hw-mono">{c.rnc || "—"}</td>
                  <td>{c.telefono || "—"}</td>
                  <td style={{ whiteSpace: "nowrap" }}><button className="hw-btn soft-blue small" onClick={(e) => { e.stopPropagation(); setSelected(c); }}>Ver</button> <button className="hw-btn small" onClick={(e) => { e.stopPropagation(); abrirEditar(c); }}><Edit2 size={12} /> Editar</button> <button className="hw-btn soft-red small" title="Eliminar cliente" onClick={(e) => { e.stopPropagation(); eliminarCliente(c); }}><Trash2 size={12} /></button></td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={5} className="hw-empty">No se encontraron clientes</td></tr>}
            </tbody>
          </table>
        </div>

        {selected && (
          <div className="hw-panel">
            <div className="hw-panel-head">
              <div className="hw-panel-title">{selected.nombre}</div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <button className="hw-btn small" onClick={() => abrirEditar(selected)}><Edit2 size={12} /> Editar cliente</button>
                <button className="hw-btn soft-red small" onClick={() => eliminarCliente(selected)}><Trash2 size={12} /> Eliminar</button>
                <button className="hw-close" onClick={() => setSelected(null)}><X size={16} /></button>
              </div>
            </div>
            <div style={{ padding: 18, fontSize: 13 }}>
              {selected.negocio && <p><b>Negocio:</b> {selected.negocio}</p>}
              {selected.rnc && <p><b>RNC/Cédula:</b> {selected.rnc}</p>}
              {selected.telefono && <p><b>Teléfono:</b> {selected.telefono}</p>}
              {selected.correo && <p><b>Correo:</b> {selected.correo}</p>}
              {selected.direccion && <p><b>Dirección:</b> {selected.direccion}</p>}
              {selected.nota && <p style={{ background: "var(--accent-soft)", padding: "8px 10px", borderRadius: 8, marginTop: 10 }}><b>Nota interna:</b> {selected.nota}</p>}
              <div style={{ marginTop: 16 }}>
                <div className="hw-panel-title" style={{ marginBottom: 8 }}>Historial de facturas</div>
                {historial.length === 0 && <div className="hw-sub">Sin facturas registradas.</div>}
                {historial.map((f) => (
                  <div key={f.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
                    <span className="hw-mono" style={{ fontSize: 12 }}>{f.ncf}</span>
                    <span>{money(calcTotal(f.items, f.aplicaItbis).total)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {open && (
        <div className="hw-modal-overlay">
          <div className="hw-modal pro" onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title">{editId ? "Editar cliente" : "Nuevo cliente"}</div><button className="hw-close" onClick={cerrarModal}><X size={18} /></button></div>
            <div className="hw-pro-body">
              <div className="hw-sec"><div className="hw-sec-title"><Users size={14} /> Datos del cliente</div><div className="hw-sec-body">
            <FieldRow label="Nombre completo *"><input className="hw-input" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></FieldRow>
            <FieldRow label="Nombre del negocio"><input className="hw-input" value={form.negocio} onChange={(e) => setForm({ ...form, negocio: e.target.value })} /></FieldRow>
            <FieldRow label="RNC / Cédula"><input className="hw-input" value={form.rnc} onChange={(e) => setForm({ ...form, rnc: e.target.value })} /></FieldRow>
              </div></div>
              <div className="hw-sec"><div className="hw-sec-title"><MapPin size={14} /> Contacto y ubicación</div><div className="hw-sec-body">
            <FieldRow label="Teléfono"><input className="hw-input" value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} /></FieldRow>
            <FieldRow label="Correo"><input className="hw-input" value={form.correo} onChange={(e) => setForm({ ...form, correo: e.target.value })} /></FieldRow>
            <FieldRow label="Dirección"><input className="hw-input" value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} /></FieldRow>
              </div></div>
              <div className="hw-sec"><div className="hw-sec-title"><ClipboardList size={14} /> Nota interna</div><div className="hw-sec-body">
            <FieldRow label="Nota interna"><textarea className="hw-input" rows={2} value={form.nota} onChange={(e) => setForm({ ...form, nota: e.target.value })} /></FieldRow>
              </div></div>
            <button className="hw-btn" style={{ width: "100%", justifyContent: "center", padding: "12px 15px", fontSize: 14 }} onClick={guardar}>{editId ? "Guardar cambios" : "Guardar cliente"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FieldRow({ label, children }) {
  return <div className="hw-field"><label className="hw-label">{label}</label>{children}</div>;
}

// Selector de cliente con buscador: escribe parte del nombre, negocio, teléfono, RNC/cédula o correo
// y la lista se filtra al instante. Funciona igual con 10 clientes que con miles.
// Cuando se abre una lista desplegable dentro de un formulario, se desplaza el formulario para que la lista se vea completa
function traerAVista(el) {
  if (el) requestAnimationFrame(() => { try { el.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) { /* sin soporte */ } });
}

function SelectorCliente({ clientes, value, onChange }) {
  const [texto, setTexto] = useState("");
  const [abierto, setAbierto] = useState(false);
  const seleccionado = clientes.find((c) => c.id === value);
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const soloDigitos = (s) => String(s || "").replace(/\D/g, "");
  const q = norm(texto).trim();
  const qDig = soloDigitos(q);
  const coincidencias = clientes
    .filter((c) => {
      if (!q) return true;
      if ([c.nombre, c.negocio, c.rnc, c.telefono, c.correo].some((x) => norm(x).includes(q))) return true;
      return qDig.length >= 3 && [c.rnc, c.telefono].some((x) => soloDigitos(x).includes(qDig));
    })
    .sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es"));
  const visibles = coincidencias.slice(0, 50);
  const etiqueta = (c) => c.nombre + (c.negocio ? " · " + c.negocio : "");

  function elegir(c) {
    onChange(c.id);
    setAbierto(false);
    setTexto("");
  }

  return (
    <div style={{ position: "relative" }}>
      <div style={{ position: "relative" }}>
        <input
          className="hw-input"
          style={{ paddingRight: seleccionado ? 34 : undefined }}
          placeholder="Buscar cliente por nombre, teléfono o RNC..."
          value={abierto ? texto : seleccionado ? etiqueta(seleccionado) : ""}
          onFocus={() => { setAbierto(true); setTexto(""); }}
          onBlur={() => setAbierto(false)}
          onChange={(e) => { setTexto(e.target.value); setAbierto(true); }}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); if (visibles[0]) elegir(visibles[0]); }
            if (e.key === "Escape") { setAbierto(false); e.target.blur(); }
          }}
        />
        {seleccionado && !abierto && (
          <button
            type="button"
            title="Quitar cliente"
            onMouseDown={(e) => { e.preventDefault(); onChange(""); }}
            style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", border: "none", background: "transparent", cursor: "pointer", color: "var(--muted)", padding: 4, display: "flex" }}
          >
            <X size={15} />
          </button>
        )}
      </div>
      {abierto && (
        <div ref={traerAVista} style={{ position: "absolute", left: 0, right: 0, top: "calc(100% + 4px)", zIndex: 60, background: "var(--panel)", border: "1px solid var(--line)", borderRadius: 10, boxShadow: "0 8px 24px rgba(16,24,39,0.14)", maxHeight: 260, overflowY: "auto" }}>
          {visibles.length === 0 ? (
            <div style={{ padding: "12px 14px", fontSize: 13, color: "var(--muted)" }}>No se encontró ningún cliente con "{texto}".</div>
          ) : (
            visibles.map((c) => (
              <div
                key={c.id}
                onMouseDown={(e) => { e.preventDefault(); elegir(c); }}
                style={{ padding: "9px 14px", cursor: "pointer", borderBottom: "1px solid var(--line)", background: c.id === value ? "var(--accent-soft)" : "transparent" }}
              >
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{c.nombre}{c.negocio ? " · " + c.negocio : ""}</div>
                {(c.telefono || c.rnc) && (
                  <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 1 }}>
                    {[c.telefono, c.rnc].filter(Boolean).join("  ·  ")}
                  </div>
                )}
              </div>
            ))
          )}
          {coincidencias.length > visibles.length && (
            <div style={{ padding: "8px 14px", fontSize: 11.5, color: "var(--muted)" }}>
              Mostrando {visibles.length} de {coincidencias.length}. Escribe más letras para afinar la búsqueda.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ItemsEditor({ items, setItems, productos, setProductos }) {
  const [nuevoIdx, setNuevoIdx] = useState(null);
  const [np, setNp] = useState({ nombre: "", codigo: "", categoria: "Otro", precio: 0, costo: 0, stock: 0, minimo: 0 });
  const [abiertoIdx, setAbiertoIdx] = useState(null);
  const [codigoRepetidoNp, setCodigoRepetidoNp] = useState(null);

  function update(idx, field, value) {
    const next = [...items];
    next[idx] = { ...next[idx], [field]: value };
    setItems(next);
  }
  function addItem() {
    setItems([...items, { nombre: "", cantidad: 1, precio: 0 }]);
  }
  function removeItem(idx) {
    setItems(items.filter((_, i) => i !== idx));
  }
  function seleccionarProducto(idx, p) {
    const next = [...items];
    next[idx] = { nombre: p.nombre, cantidad: next[idx].cantidad || 1, precio: p.precio };
    setItems(next);
    setAbiertoIdx(null);
  }
  function sugerenciasPara(texto) {
    const q = (texto || "").trim().toLowerCase();
    if (!q) return [];
    return productos.filter((p) => p.nombre?.toLowerCase().includes(q) || p.codigo?.toLowerCase().includes(q)).slice(0, 6);
  }
  function alEscribir(idx, texto) {
    update(idx, "nombre", texto);
    setAbiertoIdx(idx);
  }
  function porCodigoEnter(idx, e) {
    if (e.key !== "Enter") return;
    const texto = items[idx].nombre || "";
    const exacto = productos.find((p) => p.codigo && p.codigo.toLowerCase() === texto.trim().toLowerCase());
    const sugs = sugerenciasPara(texto);
    const elegido = exacto || (sugs.length === 1 ? sugs[0] : null);
    if (elegido) { e.preventDefault(); seleccionarProducto(idx, elegido); }
  }
  function abrirNuevoProducto(idx) {
    setNp({ nombre: items[idx]?.nombre || "", codigo: "", categoria: "Otro", precio: 0, costo: 0, stock: 0, minimo: 0 });
    setCodigoRepetidoNp(null);
    setNuevoIdx(idx);
  }
  function guardarNuevoProducto() {
    if (!np.nombre.trim()) return;
    const repetido = productoConCodigo(productos, np.codigo);
    if (repetido) { setCodigoRepetidoNp(repetido); return; }
    const producto = { id: uid(), nombre: np.nombre.trim(), codigo: np.codigo.trim(), categoria: np.categoria, precio: Number(np.precio) || 0, costo: Number(np.costo) || 0, stock: Number(np.stock) || 0, minimo: Number(np.minimo) || 0 };
    setProductos([...productos, producto]);
    seleccionarProducto(nuevoIdx, producto);
    setNuevoIdx(null);
  }

  return (
    <div>
      {items.map((it, idx) => {
        const sugs = abiertoIdx === idx ? sugerenciasPara(it.nombre) : [];
        return (
          <div className="hw-line-item" key={idx} style={{ position: "relative" }}>
            <input
              className="hw-input hw-li-nombre"
              placeholder="Nombre, código o escanea con el lector..."
              value={it.nombre}
              onChange={(e) => alEscribir(idx, e.target.value)}
              onFocus={() => setAbiertoIdx(idx)}
              onBlur={() => setTimeout(() => setAbiertoIdx((v) => (v === idx ? null : v)), 150)}
              onKeyDown={(e) => porCodigoEnter(idx, e)}
            />
            {sugs.length > 0 && (
              <div className="hw-suggest" ref={traerAVista}>
                {sugs.map((p) => (
                  <div key={p.id} className="hw-suggest-item" onMouseDown={() => seleccionarProducto(idx, p)}>
                    <span>{p.nombre}</span>
                    {p.codigo && <span className="hw-suggest-code">{p.codigo}</span>}
                  </div>
                ))}
              </div>
            )}
            <input className="hw-input hw-li-cant" type="number" min={1} value={it.cantidad} onChange={(e) => update(idx, "cantidad", Number(e.target.value))} />
            <input className="hw-input hw-li-precio" type="number" value={it.precio} onChange={(e) => update(idx, "precio", Number(e.target.value))} />
            <div className="hw-li-actions">
              {setProductos && <button className="hw-close" title="Crear producto nuevo" onClick={() => abrirNuevoProducto(idx)}><Plus size={15} /></button>}
              <button className="hw-close" onClick={() => removeItem(idx)}><X size={15} /></button>
            </div>
          </div>
        );
      })}
      <button className="hw-btn ghost small" onClick={addItem}><Plus size={13} /> Agregar línea</button>

      {nuevoIdx !== null && (
        <div className="hw-modal-overlay">
          <div className="hw-modal" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head">
              <div className="hw-modal-title">Nuevo producto rápido</div>
              <button className="hw-close" onClick={() => setNuevoIdx(null)}><X size={18} /></button>
            </div>
            <FieldRow label="Nombre *">
              <input className="hw-input" autoFocus value={np.nombre} onChange={(e) => setNp({ ...np, nombre: e.target.value })} />
            </FieldRow>
            {codigoRepetidoNp && <AvisoCodigoRepetido producto={codigoRepetidoNp} />}
            <FieldRow label="Código (barras o referencia)">
              <input className={"hw-input" + (codigoRepetidoNp ? " hw-falta" : "")} value={np.codigo} onChange={(e) => { setNp({ ...np, codigo: e.target.value }); setCodigoRepetidoNp(null); }} />
            </FieldRow>
            <FieldRow label="Categoría">
              <input className="hw-input" value={np.categoria} onChange={(e) => setNp({ ...np, categoria: e.target.value })} />
            </FieldRow>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <FieldRow label="Precio de venta">
                <input className="hw-input" type="number" value={np.precio} onChange={(e) => setNp({ ...np, precio: e.target.value })} />
              </FieldRow>
              <FieldRow label="Costo">
                <input className="hw-input" type="number" value={np.costo} onChange={(e) => setNp({ ...np, costo: e.target.value })} />
              </FieldRow>
              <FieldRow label="Stock inicial">
                <input className="hw-input" type="number" value={np.stock} onChange={(e) => setNp({ ...np, stock: e.target.value })} />
              </FieldRow>
              <FieldRow label="Mínimo">
                <input className="hw-input" type="number" value={np.minimo} onChange={(e) => setNp({ ...np, minimo: e.target.value })} />
              </FieldRow>
            </div>
            <button className="hw-btn" style={{ width: "100%", justifyContent: "center", marginTop: 12 }} onClick={guardarNuevoProducto}>Crear y usar en esta línea</button>
          </div>
        </div>
      )}
    </div>
  );
}

// Busca un producto con el mismo código (sin importar mayúsculas ni espacios). Un código vacío no cuenta.
function productoConCodigo(productos, codigo, exceptoId) {
  const c = String(codigo || "").trim().toLowerCase();
  if (!c) return null;
  return productos.find((p) => p.id !== exceptoId && String(p.codigo || "").trim().toLowerCase() === c) || null;
}

function AvisoCodigoRepetido({ producto }) {
  return (
    <div role="alert" style={{ background: "#D9453A", color: "#fff", padding: "10px 14px", borderRadius: 8, margin: "0 0 12px", fontSize: 13.5, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
      <AlertTriangle size={16} />
      <span>Este código ya existe o está creado{producto && producto.nombre ? " (" + producto.nombre + ")" : ""}. Use otro código.</span>
    </div>
  );
}

function nextNcf(facturas) {
  const nums = facturas.map((f) => parseInt(f.ncf.replace("B02", ""), 10)).filter((n) => !isNaN(n));
  const max = nums.length ? Math.max(...nums) : 40;
  return "B02" + String(max + 1).padStart(8, "0");
}

function triggerPrint(formato) {
  let styleEl = document.getElementById("hw-dynamic-page-style");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "hw-dynamic-page-style";
    document.head.appendChild(styleEl);
  }
  styleEl.innerHTML = formato === "ticket"
    ? "@page { margin: 0; }"
    : "@page { size: letter; margin: 14mm; }";
  setTimeout(() => window.print(), 50);
}

function triggerPrintLabel() {
  let styleEl = document.getElementById("hw-dynamic-page-style");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "hw-dynamic-page-style";
    document.head.appendChild(styleEl);
  }
  styleEl.innerHTML = "@page { size: 2in 1in; margin: 1.5mm; }";
  setTimeout(() => window.print(), 50);
}

async function guardarComoImagen(nodo, nombreArchivo) {
  if (!nodo) return;
  try {
    const canvas = await html2canvas(nodo, { scale: 3, backgroundColor: "#ffffff" });
    const link = document.createElement("a");
    link.download = nombreArchivo + ".png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  } catch (e) {
    console.error("No se pudo guardar la imagen:", e);
    alert("No se pudo guardar como imagen. Prueba con \"Imprimir / Guardar como PDF\".");
  }
}

async function generarPDFBlob(nodo, formato) {
  // Escala adaptable: en celulares (poca memoria) se usa una escala menor y se
  // limita el tamaño total de la imagen para que el navegador no se congele.
  const esMovil = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
  const altoCss = Math.max(nodo.scrollHeight || 0, 1);
  const anchoCss = Math.max(nodo.scrollWidth || 0, 1);
  const maxPixeles = esMovil ? 4_000_000 : 16_000_000;
  let escala = esMovil ? 2 : 3;
  while (escala > 1 && anchoCss * altoCss * escala * escala > maxPixeles) escala -= 0.5;
  if (escala < 1) escala = 1;
  const calidad = esMovil ? 0.85 : 0.92;
  const canvas = await html2canvas(nodo, { scale: escala, backgroundColor: "#ffffff" });
  const pxToMm = 25.4 / (96 * escala);

  let pdf;
  if (formato === "ticket") {
    const imgWidthMm = canvas.width * pxToMm;
    const imgHeightMm = canvas.height * pxToMm;
    pdf = new jsPDF({ unit: "mm", format: [imgWidthMm, imgHeightMm] });
    pdf.addImage(canvas.toDataURL("image/jpeg", calidad), "JPEG", 0, 0, imgWidthMm, imgHeightMm);
  } else {
    // Carta: si el documento es largo, se reparte en varias páginas (antes se cortaba al final de la primera,
    // y se perdían el código QR y la garantía). Los cortes se hacen en filas en blanco para no partir el texto.
    pdf = new jsPDF({ unit: "mm", format: "letter" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margen = 10;
    const drawWidth = pageWidth - margen * 2;
    const mmPorPx = drawWidth / canvas.width;
    const altoPaginaPx = Math.floor((pageHeight - margen * 2) / mmPorPx);
    const ctx = canvas.getContext("2d");
    const altoTotalMm = canvas.height * mmPorPx;
    const altoUtilMm = pageHeight - margen * 2;
    if (altoTotalMm <= altoUtilMm * 1.18) {
      // Cabe en una hoja con una pequeña reducción (hasta ~15 %): se deja todo en una sola página.
      const k = Math.min(1, altoUtilMm / altoTotalMm);
      const anchoMm = drawWidth * k;
      pdf.addImage(canvas.toDataURL("image/jpeg", calidad), "JPEG", (pageWidth - anchoMm) / 2, margen, anchoMm, altoTotalMm * k);
      canvas.width = 0; canvas.height = 0;
      return pdf;
    }
    let y = 0;
    let primera = true;
    while (y < canvas.height) {
      let fin = Math.min(y + altoPaginaPx, canvas.height);
      if (fin < canvas.height) {
        const limite = Math.max(y + Math.floor(altoPaginaPx * 0.6), fin - 260);
        for (let yy = fin; yy > limite; yy--) {
          const fila = ctx.getImageData(0, yy, canvas.width, 1).data;
          let blanca = true;
          for (let i = 0; i < fila.length; i += 4) {
            if (fila[i] < 235 || fila[i + 1] < 235 || fila[i + 2] < 235) { blanca = false; break; }
          }
          if (blanca) { fin = yy; break; }
        }
      }
      const alto = Math.max(1, fin - y);
      const trozo = document.createElement("canvas");
      trozo.width = canvas.width;
      trozo.height = alto;
      trozo.getContext("2d").drawImage(canvas, 0, y, canvas.width, alto, 0, 0, canvas.width, alto);
      if (!primera) pdf.addPage();
      pdf.addImage(trozo.toDataURL("image/jpeg", calidad), "JPEG", margen, margen, drawWidth, alto * mmPorPx);
      trozo.width = 0;
      primera = false;
      y = fin;
    }
  }
  canvas.width = 0; canvas.height = 0; // libera memoria del celular
  return pdf;
}

async function guardarComoPDF(nodo, nombreArchivo, formato) {
  if (!nodo) return;
  try {
    const pdf = await generarPDFBlob(nodo, formato);
    pdf.save(nombreArchivo + ".pdf");
  } catch (e) {
    console.error("No se pudo generar el PDF:", e);
    alert("No se pudo generar el PDF. Prueba con \"Imprimir\" y elige \"Guardar como PDF\" en el diálogo.");
  }
}

async function compartirComoPDF(nodo, nombreArchivo, formato, titulo, pdfPreGenerado) {
  if (!nodo) return;
  try {
    const pdf = pdfPreGenerado || (await generarPDFBlob(nodo, formato));
    const blob = pdf.output("blob");
    const archivo = new File([blob], nombreArchivo + ".pdf", { type: "application/pdf" });

    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      try {
        await navigator.share({ files: [archivo], title: titulo || nombreArchivo });
      } catch (err) {
        if (err && err.name === "AbortError") return;
        // Si el celular bloquea el menú de compartir por haber tardado en armar el PDF, se descarga.
        pdf.save(nombreArchivo + ".pdf");
        alert("El PDF se descargó. Búsquelo en sus descargas y compártalo desde ahí (WhatsApp, correo, etc.).");
      }
    } else {
      // El navegador no soporta compartir archivos directamente (común en computadoras de escritorio):
      // se descarga el PDF para que lo compartas manualmente.
      pdf.save(nombreArchivo + ".pdf");
      alert("Tu navegador no permite compartir directamente desde aquí, así que se descargó el PDF. Adjúntalo manualmente en WhatsApp, correo, etc.");
    }
  } catch (e) {
    if (e && e.name === "AbortError") return; // el usuario cerró el menú de compartir
    console.error("No se pudo compartir el PDF:", e);
    alert("No se pudo compartir el PDF. Prueba con \"Guardar PDF\" y compártelo manualmente.");
  }
}

function EtiquetaPreview({ producto, onClose }) {
  const barcodeRef = useRef(null);
  const portalRef = useRef(null);
  const [cantidad, setCantidad] = useState(1);

  useEffect(() => {
    setCantidad(1);
  }, [producto]);

  useEffect(() => {
    if (barcodeRef.current && producto?.codigo) {
      try {
        JsBarcode(barcodeRef.current, producto.codigo, { format: "CODE128", width: 1.3, height: 30, displayValue: true, fontSize: 9, margin: 2 });
      } catch (e) { console.error("No se pudo generar el código de barras de la etiqueta:", e); }
    }
  }, [producto]);

  const n = Math.max(1, Math.min(200, Number(cantidad) || 1));

  useEffect(() => {
    if (!producto?.codigo || !portalRef.current) return;
    const svgs = portalRef.current.querySelectorAll("svg.hw-etiqueta-barcode-print");
    svgs.forEach((svg) => {
      try {
        JsBarcode(svg, producto.codigo, { format: "CODE128", width: 1.3, height: 30, displayValue: true, fontSize: 9, margin: 2 });
      } catch (e) { console.error("No se pudo generar el código de barras de la etiqueta:", e); }
    });
  }, [producto, n]);

  if (!producto) return null;
  return (
    <div className="hw-modal-overlay" onClick={onClose}>
      <div className="hw-modal" style={{ maxWidth: 320 }} onClick={(e) => e.stopPropagation()}>
        <div className="hw-modal-head"><div className="hw-modal-title">Etiqueta para imprimir</div><button className="hw-close" onClick={onClose}><X size={18} /></button></div>
        {!producto.codigo ? (
          <div style={{ color: "var(--red)", fontSize: 13.5, padding: "10px 0" }}>Este producto no tiene un código asignado. Agrégale uno en Inventario primero.</div>
        ) : (
          <>
            <div className="hw-print-paper" style={{ border: "1px dashed #ccc", padding: 12, textAlign: "center", margin: "10px 0", width: "2in", boxSizing: "border-box" }}>
              <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 4, wordBreak: "break-word" }}>{producto.nombre}</div>
              <svg ref={barcodeRef}></svg>
            </div>
            <FieldRow label="Cantidad de etiquetas a imprimir">
              <input className="hw-input" type="number" min={1} max={200} value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
            </FieldRow>
            <button className="hw-btn" style={{ width: "100%", justifyContent: "center" }} onClick={triggerPrintLabel}>
              <Printer size={15} /> Imprimir {n > 1 ? `${n} etiquetas` : "etiqueta"}
            </button>
            <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 8, textAlign: "center" }}>
              En el diálogo de impresión, elige tu impresora Zebra. El tamaño ya está ajustado para etiqueta pequeña (2 x 1 pulgadas) — puedes cambiarlo ahí mismo si tu etiqueta es de otro tamaño.
            </div>

            {createPortal(
              <div id="hw-label-print-target" ref={portalRef}>
                {Array.from({ length: n }).map((_, i) => (
                  <div key={i} className="hw-etiqueta-print-item">
                    <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 4, wordBreak: "break-word", textAlign: "center" }}>{producto.nombre}</div>
                    <div style={{ textAlign: "center" }}><svg className="hw-etiqueta-barcode-print"></svg></div>
                  </div>
                ))}
              </div>,
              document.body
            )}
          </>
        )}
      </div>
    </div>
  );
}

function PrintPreview({ doc, onClose, negocio, productos = [] }) {
  const [formato, setFormato] = useState("carta");
  const [pdfListo, setPdfListo] = useState(false);
  const paperRef = useRef(null);
  const printPaperRef = useRef(null);
  const qrRef = useRef(null);
  const printQrRef = useRef(null);
  const pdfCacheRef = useRef(null); // { formato, pdf } ya generado, listo para compartir al instante
  const [logoTermico, setLogoTermico] = useState("");

  // Versión del logo en blanco y negro puro (sin grises), recortada, para impresoras térmicas de tickets.
  useEffect(() => {
    if (!negocio.logo) { setLogoTermico(""); return; }
    let activo = true;
    const img = new Image();
    img.onload = () => {
      try {
        const w = 640;
        const h = Math.max(1, Math.round((img.naturalHeight * w) / (img.naturalWidth || 1)));
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const d = ctx.getImageData(0, 0, w, h);
        const px = d.data;
        for (let i = 0; i < px.length; i += 4) {
          const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
          const v = lum < 200 ? 0 : 255;
          px[i] = px[i + 1] = px[i + 2] = v;
          px[i + 3] = 255;
        }
        ctx.putImageData(d, 0, 0);
        // Recorta el espacio en blanco alrededor del logo.
        let minX = w, minY = h, maxX = -1, maxY = -1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (px[(y * w + x) * 4] === 0) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        let salida = c;
        if (maxX >= minX && maxY >= minY) {
          const pad = 4;
          const sx = Math.max(0, minX - pad);
          const sy = Math.max(0, minY - pad);
          const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
          const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);
          const c2 = document.createElement("canvas");
          c2.width = sw; c2.height = sh;
          const ctx2 = c2.getContext("2d");
          ctx2.fillStyle = "#fff";
          ctx2.fillRect(0, 0, sw, sh);
          ctx2.drawImage(c, sx, sy, sw, sh, 0, 0, sw, sh);
          salida = c2;
        }
        if (activo) setLogoTermico(salida.toDataURL("image/png"));
      } catch (e) {
        console.error("No se pudo preparar el logo para la impresora térmica:", e);
      }
    };
    img.src = negocio.logo;
    return () => { activo = false; };
  }, [negocio.logo]);

  useEffect(() => {
    const contenido = negocio.instagram && negocio.instagram.trim()
      ? negocio.instagram.trim()
      : `${negocio.nombre} | Comprobante: ${doc?.numero} | Fecha: ${fmtFecha(doc?.fecha)}`;
    if (qrRef.current && doc?.numero) {
      QRCode.toCanvas(qrRef.current, contenido, { width: 100, margin: 1 }, (err) => {
        if (err) console.error("No se pudo generar el código QR:", err);
      });
    }
    if (printQrRef.current && doc?.numero) {
      QRCode.toCanvas(printQrRef.current, contenido, { width: 110, margin: 1 }, (err) => {
        if (err) console.error("No se pudo generar el código QR de impresión:", err);
      });
    }
  }, [doc?.numero, formato]);

  // Prepara el PDF en segundo plano en cuanto se abre la vista previa (o cambia el formato),
  // para que al presionar "Compartir PDF" el navegador aún reconozca la acción como iniciada
  // por el usuario (los celulares cancelan el menú de compartir si tarda mucho en generarse).
  useEffect(() => {
    setPdfListo(false);
    pdfCacheRef.current = null;
    if (!doc?.numero) return;
    const t = setTimeout(async () => {
      // Deja que la pantalla termine de dibujarse antes del trabajo pesado (evita congelarse en celulares).
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      try {
        const pdf = await generarPDFBlob(printPaperRef.current, formato);
        pdfCacheRef.current = { formato, pdf };
        setPdfListo(true);
      } catch (e) {
        console.error("No se pudo pre-generar el PDF:", e);
        // Si falla, no dejamos el botón en "preparando..." para siempre:
        // se habilita igual y generará el PDF al presionarlo.
        pdfCacheRef.current = null;
        setPdfListo(true);
      }
    }, 900);
    return () => clearTimeout(t);
  }, [doc?.numero, formato]);

  if (!doc) return null;
  const totals = calcTotal(doc.items, doc.aplicaItbis);
  const esFactura = doc.tipo === "Factura";
  const tasaUsd = Number(negocio.tasaDolar) || 0;
  const conAvance = Number(doc.avance) > 0 && Number(doc.saldoPendiente) > 0.009;
  const avanceLabel = esFactura ? "Avance a total de factura" : "Avance requerido";
  const avanceTotalDoc = Number(doc.avance || 0) + Number(doc.saldoPendiente || 0);
  const avancePctTxt = avanceTotalDoc > 0 ? (Math.round((Number(doc.avance) / avanceTotalDoc) * 1000) / 10).toString().replace(/\.0$/, "") : "";
  const notaImp = esFactura ? String(doc.notaImportante || "").trim() : "";
  const notaBoxStyle = { border: "1.5px solid #E0791C", borderRadius: 8, padding: "7px 10px", margin: "8px 0", fontSize: "inherit", lineHeight: 1.45, whiteSpace: "pre-wrap", textAlign: "left", color: "#374151" };
  const notaTitStyle = { color: "#E0791C", fontWeight: 800, fontSize: "1.1em" };
  const colorExacto = { WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" };
  const avanceBoxStyle = { background: "#D9600A", color: "#fff", borderRadius: 8, padding: "7px 10px", margin: "6px 0", fontWeight: 700, gap: 10, ...colorExacto };
  const cajaUsdStyle = { border: "1.5px solid #E0791C", borderRadius: 8, padding: "6px 10px", margin: "8px 0" };
  const saldoBoxStyle = { background: "#C62828", color: "#fff", borderRadius: 8, padding: "7px 10px", margin: "6px 0", fontWeight: 700, gap: 10, ...colorExacto };
  function caracteristicasDe(nombre) {
    const p = productos.find((p) => p.nombre === nombre);
    return (p && p.caracteristicas && p.caracteristicas.trim()) || "";
  }
  function codigoDe(it) {
    if (it.codigo && String(it.codigo).trim()) return String(it.codigo).trim();
    const p = productos.find((p) => p.nombre === it.nombre);
    return (p && p.codigo && String(p.codigo).trim()) || "";
  }

  return (
    <div className="hw-modal-overlay" onClick={onClose}>
      <div className="hw-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="hw-modal-head">
          <div className="hw-modal-title">Vista previa · {esFactura ? "Factura" : "Cotización"}</div>
          <button className="hw-close" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="hw-print-tabs">
          <button className={"hw-print-tab" + (formato === "carta" ? " active" : "")} onClick={() => setFormato("carta")}>Formato Carta</button>
          <button className={"hw-print-tab" + (formato === "ticket" ? " active" : "")} onClick={() => setFormato("ticket")}>Formato Ticket</button>
        </div>

        <div className="hw-paper-wrap">
          {formato === "carta" ? (
            <div className="hw-print-paper hw-paper-carta" ref={paperRef}>
              {negocio.logo && <img src={negocio.logo} alt="Logo" className="hw-paper-logo" style={{ float: "right" }} />}
              <div className="hw-paper-h1">{negocio.nombre}</div>
              {negocio.eslogan && <div style={{ fontStyle: "italic", fontSize: 11.5, color: "#666" }}>{negocio.eslogan}</div>}
              <div>{negocio.direccion}</div>
              <div>Tel/WhatsApp: {negocio.telefono}</div>
              <div className="hw-paper-line" />
              <div style={{ fontWeight: 700 }}>{esFactura ? "FACTURA DE CONSUMO" : "COTIZACIÓN"}</div>
              <div>{esFactura ? "NCF: " : "No.: "}{doc.numero}</div>
              <div>Fecha: {fmtFecha(doc.fecha)}{formatearFechaHora(doc.creadoEn) ? ` · Procesado: ${formatearFechaHora(doc.creadoEn)}` : ""}</div>
              {doc.creadoEn && <div>{esFactura ? "Factura No: " : "Cotización No: "}{doc.numero}{secuenciaCompacta(doc.creadoEn)}</div>}
              {doc.atendidoPor && <div>Atendido por: {doc.atendidoPor}</div>}
              <div className="hw-paper-line" />
              <div><b>Cliente:</b> {doc.clienteNombre}</div>
              {doc.clienteNegocio && <div>{doc.clienteNegocio}</div>}
              {doc.clienteRnc && <div>RNC/Cédula: {doc.clienteRnc}</div>}
              <div className="hw-paper-line" />
              <table className="hw-paper-table" style={{ width: "100%" }}>
                <thead><tr style={{ textAlign: "left", fontWeight: 700 }}><td>Descripción</td><td>Cant.</td><td>Precio</td><td style={{ textAlign: "right" }}>Total</td></tr></thead>
                <tbody>
                  {doc.items.map((it, i) => {
                    const carac = caracteristicasDe(it.nombre);
                    return (
                      <tr key={i}>
                        <td>
                          {it.nombre}
                          {codigoDe(it) && <div style={{ fontSize: 10.5, color: "#555", marginTop: 1 }}>Cód: {codigoDe(it)}</div>}
                          {carac && <div style={{ fontSize: 10.5, color: "#777", marginTop: 2 }}>{carac}</div>}
                        </td>
                        <td>{it.cantidad}</td><td>{money(it.precio)}</td><td style={{ textAlign: "right" }}>{money(it.cantidad * it.precio)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="hw-paper-line" />
              <div className="hw-paper-total-row"><span>Subtotal</span><span>{money(totals.sub)}</span></div>
              <div className="hw-paper-total-row"><span>{doc.aplicaItbis === false ? "ITBIS (exento)" : "ITBIS (18%)"}</span><span>{money(totals.itbis)}</span></div>
              <div className="hw-paper-total-row grand"><span>Total</span><span>{money(totals.total)}</span></div>
              {conAvance && (<><div className="hw-paper-total-row" style={avanceBoxStyle}><span>{avanceLabel} ({avancePctTxt}%)</span><span>{money(doc.avance)}</span></div><div className="hw-paper-total-row" style={saldoBoxStyle}><span>Saldo pendiente</span><span>{money(doc.saldoPendiente)}</span></div></>)}
              {tasaUsd > 0 && (
                <>
                  <div className="hw-paper-total-row" style={{ marginTop: 6, fontSize: 10.5, color: "#6B7280" }}><span>Equivalente en US$ (tasa RD$ {tasaUsd.toLocaleString("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})</span><span></span></div>
                  <div className="hw-paper-total-row"><span>Subtotal US$</span><span>{moneyUsd(totals.sub, tasaUsd)}</span></div>
                  <div className="hw-paper-total-row"><span>ITBIS US$</span><span>{moneyUsd(totals.itbis, tasaUsd)}</span></div>
                  <div className="hw-paper-total-row grand"><span>Total US$</span><span>{moneyUsd(totals.total, tasaUsd)}</span></div>
                  {conAvance && esFactura && (<div style={cajaUsdStyle}><><div className="hw-paper-total-row"><span>Avance US$</span><span>{moneyUsd(doc.avance, tasaUsd)}</span></div><div className="hw-paper-total-row"><span>Saldo pendiente US$</span><span>{moneyUsd(doc.saldoPendiente, tasaUsd)}</span></div></></div>)}
                </>
              )}
              {esFactura && doc.metodo && <div style={{ marginTop: 6 }}>Método de pago: {doc.metodo}</div>}
              {notaImp && <div style={notaBoxStyle}><span style={notaTitStyle}>Nota importante:</span> {notaImp}</div>}
              {!esFactura && (<div style={cajaUsdStyle}>{tasaUsd > 0 && conAvance && <><div className="hw-paper-total-row"><span>Avance US$</span><span>{moneyUsd(doc.avance, tasaUsd)}</span></div><div className="hw-paper-total-row"><span>Saldo pendiente US$</span><span>{moneyUsd(doc.saldoPendiente, tasaUsd)}</span></div></>}<div style={{ marginTop: tasaUsd > 0 && conAvance ? 4 : 0 }}>Validez de la cotización: 15 días</div></div>)}
              <div className="hw-paper-line" />
              <div style={{ textAlign: "center", color: "#777" }}>¡Gracias por su preferencia!</div>
              <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 8 }}>
                <div style={{ flexShrink: 0 }}><canvas ref={qrRef}></canvas></div>
                <div style={{ flex: 1, border: "1.5px solid #E0791C", borderRadius: 8, padding: "7px 9px", fontSize: 9.5, lineHeight: 1.45, textAlign: "left", color: "#374151" }}>
                  <b style={{ color: "#E0791C", fontSize: 12, fontWeight: 800 }}>Importante:</b> la garantía de los equipos nuevos es de 2 años y la de los equipos refurbished es de 1 mes. El servicio de instalación cubre una garantía de 3 meses.
                  Ninguna garantía cubre picos eléctricos ni mala manipulación del equipo por el cliente o terceros. Si el equipo presenta alteraciones en el sello de garantía, esta no aplica.
                  Gracias por su comprensión.
                </div>
              </div>
            </div>
          ) : (
            <div className="hw-print-paper hw-paper-ticket" ref={paperRef}>
              <div style={{ textAlign: "center" }}>
                {negocio.logo && <img src={negocio.logo} alt="Logo" className="hw-ticket-logo" />}
                <div className="hw-paper-h1" style={{ fontSize: 12 }}>{negocio.nombre}</div>
                {negocio.eslogan && <div style={{ fontStyle: "italic", fontSize: 10.5, color: "#666" }}>{negocio.eslogan}</div>}
                <div>{negocio.direccion}</div>
                <div>{negocio.telefono}</div>
              </div>
              <div className="hw-paper-line" />
              <div>{esFactura ? "FACTURA CONSUMO" : "COTIZACIÓN"}</div>
              <div>{esFactura ? "NCF: " : "No.: "}{doc.numero}</div>
              <div>Fecha: {fmtFecha(doc.fecha)}{formatearFechaHora(doc.creadoEn) ? ` · Procesado: ${formatearFechaHora(doc.creadoEn)}` : ""}</div>
              {doc.creadoEn && <div>{esFactura ? "Factura No: " : "Cotización No: "}{doc.numero}{secuenciaCompacta(doc.creadoEn)}</div>}
              {doc.atendidoPor && <div>Atendido por: {doc.atendidoPor}</div>}
              <div>Cliente: {doc.clienteNombre}</div>
              <div className="hw-paper-line" />
              {doc.items.map((it, i) => {
                const carac = caracteristicasDe(it.nombre);
                return (
                  <div key={i} style={{ marginBottom: 4 }}>
                    <div>{it.nombre}</div>
                    {codigoDe(it) && <div style={{ fontSize: 10, color: "#555" }}>Cód: {codigoDe(it)}</div>}
                    {carac && <div style={{ fontSize: 10, color: "#777" }}>{carac}</div>}
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>{it.cantidad} x {money(it.precio)}</span>
                      <span>{money(it.cantidad * it.precio)}</span>
                    </div>
                  </div>
                );
              })}
              <div className="hw-paper-line" />
              <div className="hw-paper-total-row"><span>Subtotal</span><span>{money(totals.sub)}</span></div>
              <div className="hw-paper-total-row"><span>{doc.aplicaItbis === false ? "ITBIS (exento)" : "ITBIS"}</span><span>{money(totals.itbis)}</span></div>
              <div className="hw-paper-total-row grand"><span>TOTAL</span><span>{money(totals.total)}</span></div>
              {conAvance && (<><div className="hw-paper-total-row" style={{ fontWeight: 700, gap: 6 }}><span>{avanceLabel} ({avancePctTxt}%)</span><span>{money(doc.avance)}</span></div><div className="hw-paper-total-row" style={{ fontWeight: 700, gap: 6, border: "1.5px solid #000", borderRadius: 6, padding: "4px 6px", margin: "6px 0" }}><span>Saldo pendiente</span><span>{money(doc.saldoPendiente)}</span></div></>)}
              {tasaUsd > 0 && (
                <>
                  <div className="hw-paper-total-row" style={{ marginTop: 6, fontSize: 10.5, color: "#6B7280" }}><span>Equivalente en US$ (tasa RD$ {tasaUsd.toLocaleString("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})</span><span></span></div>
                  <div className="hw-paper-total-row"><span>Subtotal US$</span><span>{moneyUsd(totals.sub, tasaUsd)}</span></div>
                  <div className="hw-paper-total-row"><span>ITBIS US$</span><span>{moneyUsd(totals.itbis, tasaUsd)}</span></div>
                  <div className="hw-paper-total-row grand"><span>Total US$</span><span>{moneyUsd(totals.total, tasaUsd)}</span></div>
                  {conAvance && (<><div className="hw-paper-total-row"><span>Avance US$</span><span>{moneyUsd(doc.avance, tasaUsd)}</span></div><div className="hw-paper-total-row"><span>Saldo pendiente US$</span><span>{moneyUsd(doc.saldoPendiente, tasaUsd)}</span></div></>)}
                </>
              )}
              {esFactura && doc.metodo && <div style={{ marginTop: 6 }}>Pago: {doc.metodo}</div>}
              {notaImp && <div style={notaBoxStyle}><span style={notaTitStyle}>Nota importante:</span> {notaImp}</div>}
              <div className="hw-paper-line" />
              <div style={{ textAlign: "center" }}>¡Gracias por su preferencia!</div>
              <div style={{ textAlign: "center", marginTop: 8 }}><canvas ref={qrRef}></canvas></div>
            </div>
          )}
        </div>

        {createPortal(
          <div id="hw-print-target">
            {formato === "carta" ? (
              <div className="hwp-page" ref={printPaperRef}>
                <div className="hwp-header">
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                    {negocio.logo && <img src={negocio.logo} alt="Logo" className="hwp-logo" />}
                    <div>
                      <div className="hwp-brand">{negocio.nombre}</div>
                      {negocio.eslogan && <div className="hwp-slogan">{negocio.eslogan}</div>}
                      <div className="hwp-contact">{negocio.direccion}</div>
                      <div className="hwp-contact">Tel/WhatsApp: {negocio.telefono}</div>
                    </div>
                  </div>
                  <div className="hwp-doctype">
                    <div className="hwp-doctype-label">{esFactura ? "FACTURA DE CONSUMO" : "COTIZACIÓN"}</div>
                    <div className="hwp-doctype-num">{esFactura ? "NCF " : "No. "}{doc.numero}</div>
                    <div className="hwp-doctype-date">Fecha: {fmtFecha(doc.fecha)}</div>
                    {formatearFechaHora(doc.creadoEn) && <div className="hwp-doctype-date">Procesado: {formatearFechaHora(doc.creadoEn)}</div>}
                    {doc.creadoEn && <div className="hwp-doctype-date">{esFactura ? "Factura No: " : "Cotización No: "}{doc.numero}{secuenciaCompacta(doc.creadoEn)}</div>}
                    {doc.atendidoPor && <div className="hwp-doctype-date">Atendido por: {doc.atendidoPor}</div>}
                  </div>
                </div>
                <div className="hwp-rule" />
                <div className="hwp-cliente">
                  <div><b>Cliente:</b> {doc.clienteNombre}</div>
                  <div className="hwp-cliente-grid">
                    {doc.clienteNegocio && <div className="hwp-cliente-sub">Negocio: {doc.clienteNegocio}</div>}
                    {doc.clienteRnc && <div className="hwp-cliente-sub">RNC/Cédula: {doc.clienteRnc}</div>}
                    {doc.clienteTelefono && <div className="hwp-cliente-sub">Teléfono: {doc.clienteTelefono}</div>}
                    {doc.clienteCorreo && <div className="hwp-cliente-sub">Correo: {doc.clienteCorreo}</div>}
                    {doc.clienteDireccion && <div className="hwp-cliente-sub" style={{ gridColumn: "1 / -1" }}>Dirección: {doc.clienteDireccion}</div>}
                  </div>
                </div>
                <table className="hwp-table">
                  <thead><tr><td>Descripción</td><td>Cant.</td><td>Precio</td><td style={{ textAlign: "right" }}>Total</td></tr></thead>
                  <tbody>
                    {doc.items.map((it, i) => {
                      const carac = caracteristicasDe(it.nombre);
                      return (
                        <tr key={i}>
                          <td>
                            {it.nombre}
                            {codigoDe(it) && <div style={{ fontSize: 10.5, color: "#4B5563", marginTop: 1, fontWeight: 400 }}>Cód: {codigoDe(it)}</div>}
                            {carac && <div style={{ fontSize: 10.5, color: "#6B7280", marginTop: 2, fontWeight: 400 }}>{carac}</div>}
                          </td>
                          <td>{it.cantidad}</td><td>{money(it.precio)}</td><td style={{ textAlign: "right" }}>{money(it.cantidad * it.precio)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="hwp-bottom">
                  <div className="hwp-notes">
                    {esFactura && doc.metodo && <div>Método de pago: {doc.metodo}</div>}
                    {!esFactura && <div>Validez de la cotización: 15 días</div>}
                  </div>
                  <div className="hwp-totals">
                    <div className="hwp-total-row"><span>Subtotal</span><span>{money(totals.sub)}</span></div>
                    <div className="hwp-total-row"><span>{doc.aplicaItbis === false ? "ITBIS (exento)" : "ITBIS (18%)"}</span><span>{money(totals.itbis)}</span></div>
                    <div className="hwp-total-row grand"><span>Total</span><span>{money(totals.total)}</span></div>
              {conAvance && (<><div className="hwp-total-row" style={avanceBoxStyle}><span>{avanceLabel} ({avancePctTxt}%)</span><span>{money(doc.avance)}</span></div><div className="hwp-total-row" style={saldoBoxStyle}><span>Saldo pendiente</span><span>{money(doc.saldoPendiente)}</span></div></>)}
                    {tasaUsd > 0 && (
                <>
                  <div className="hwp-total-row" style={{ marginTop: 6, fontSize: 10.5, color: "#6B7280" }}><span>Equivalente en US$ (tasa RD$ {tasaUsd.toLocaleString("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})</span><span></span></div>
                  <div className="hwp-total-row"><span>Subtotal US$</span><span>{moneyUsd(totals.sub, tasaUsd)}</span></div>
                  <div className="hwp-total-row"><span>ITBIS US$</span><span>{moneyUsd(totals.itbis, tasaUsd)}</span></div>
                  <div className="hwp-total-row grand"><span>Total US$</span><span>{moneyUsd(totals.total, tasaUsd)}</span></div>
                  {conAvance && (<div style={cajaUsdStyle}><><div className="hwp-total-row"><span>Avance US$</span><span>{moneyUsd(doc.avance, tasaUsd)}</span></div><div className="hwp-total-row"><span>Saldo pendiente US$</span><span>{moneyUsd(doc.saldoPendiente, tasaUsd)}</span></div></></div>)}
                </>
              )}
                  </div>
                </div>
                {notaImp && <div style={{ ...notaBoxStyle, fontSize: 11.5, margin: "10px 0 0" }}><span style={{ ...notaTitStyle, fontSize: 13.5 }}>Nota importante:</span> {notaImp}</div>}
                <div className="hwp-footer">
                  <div className="hwp-thanks-line">¡Gracias por su preferencia!</div>
                  <div className="hwp-footer-row">
                    <div className="hwp-qr-wrap"><canvas ref={printQrRef}></canvas></div>
                    <div className="hwp-warranty">
                      <b>Importante:</b> la garantía de los equipos nuevos es de 2 años y la de los equipos refurbished es de 1 mes. El servicio de instalación cubre una garantía de 3 meses.
                      Ninguna garantía cubre picos eléctricos ni mala manipulación del equipo por el cliente o terceros. Si el equipo presenta alteraciones en el sello de garantía, esta no aplica.
                      Gracias por su comprensión.
                    </div>
                  </div>
                  <div className="hwp-footer-text">Documento generado por {negocio.nombre}</div>
                </div>
              </div>
            ) : (
              <div className="hwp-ticket" ref={printPaperRef}>
                {logoTermico && <img src={logoTermico} alt="Logo" className="hw-logo-termico" />}
                {negocio.logo && <img src={negocio.logo} alt="Logo" className="hw-ticket-logo hw-logo-pantalla" />}
                <div className="hwp-t-h1">{negocio.nombre}</div>
                {negocio.eslogan && <div style={{ fontStyle: "italic", fontSize: 10.5, color: "#666", textAlign: "center" }}>{negocio.eslogan}</div>}
                <div style={{ textAlign: "center" }}>{negocio.direccion}</div>
                <div style={{ textAlign: "center" }}>{negocio.telefono}</div>
                <div className="hwp-t-line" />
                <div>{esFactura ? "FACTURA CONSUMO" : "COTIZACIÓN"}</div>
                <div>{esFactura ? "NCF: " : "No.: "}{doc.numero}</div>
                <div>Fecha: {fmtFecha(doc.fecha)}{formatearFechaHora(doc.creadoEn) ? ` · Procesado: ${formatearFechaHora(doc.creadoEn)}` : ""}</div>
                {doc.creadoEn && <div>{esFactura ? "Factura No: " : "Cotización No: "}{doc.numero}{secuenciaCompacta(doc.creadoEn)}</div>}
                {doc.atendidoPor && <div>Atendido por: {doc.atendidoPor}</div>}
                <div>Cliente: {doc.clienteNombre}</div>
                {doc.clienteNegocio && <div>Negocio: {doc.clienteNegocio}</div>}
                {doc.clienteRnc && <div>RNC/Cédula: {doc.clienteRnc}</div>}
                {doc.clienteTelefono && <div>Tel: {doc.clienteTelefono}</div>}
                {doc.clienteCorreo && <div>Correo: {doc.clienteCorreo}</div>}
                {doc.clienteDireccion && <div>Dirección: {doc.clienteDireccion}</div>}
                <div className="hwp-t-line" />
                {doc.items.map((it, i) => {
                  const carac = caracteristicasDe(it.nombre);
                  return (
                    <div key={i} style={{ marginBottom: 4 }}>
                      <div>{it.nombre}</div>
                      {codigoDe(it) && <div style={{ fontSize: 10, color: "#4B5563" }}>Cód: {codigoDe(it)}</div>}
                      {carac && <div style={{ fontSize: 10, color: "#6B7280" }}>{carac.length > 90 ? carac.slice(0, 90).trim() + "…" : carac}</div>}
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>{it.cantidad} x {money(it.precio)}</span>
                        <span>{money(it.cantidad * it.precio)}</span>
                      </div>
                    </div>
                  );
                })}
                <div className="hwp-t-line" />
                <div className="hwp-t-total"><span>Subtotal</span><span>{money(totals.sub)}</span></div>
                <div className="hwp-t-total"><span>{doc.aplicaItbis === false ? "ITBIS (exento)" : "ITBIS"}</span><span>{money(totals.itbis)}</span></div>
                <div className="hwp-t-total grand"><span>TOTAL</span><span>{money(totals.total)}</span></div>
              {conAvance && (<><div className="hwp-t-total"><span>{avanceLabel}</span><span>{money(doc.avance)}</span></div><div className="hwp-t-total caja"><span>Saldo pendiente</span><span>{money(doc.saldoPendiente)}</span></div></>)}
                {tasaUsd > 0 && (
                <>
                  <div className="hwp-t-total" style={{ marginTop: 6, fontSize: 10.5, color: "#6B7280" }}><span>Equivalente en US$ (tasa RD$ {tasaUsd.toLocaleString("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})</span><span></span></div>
                  <div className="hwp-t-total"><span>Subtotal US$</span><span>{moneyUsd(totals.sub, tasaUsd)}</span></div>
                  <div className="hwp-t-total"><span>ITBIS US$</span><span>{moneyUsd(totals.itbis, tasaUsd)}</span></div>
                  <div className="hwp-t-total grand"><span>Total US$</span><span>{moneyUsd(totals.total, tasaUsd)}</span></div>
                  {conAvance && (<><div className="hwp-t-total"><span>Avance US$</span><span>{moneyUsd(doc.avance, tasaUsd)}</span></div><div className="hwp-t-total"><span>Saldo pendiente US$</span><span>{moneyUsd(doc.saldoPendiente, tasaUsd)}</span></div></>)}
                </>
              )}
                {esFactura && doc.metodo && <div style={{ marginTop: 6 }}>Pago: {doc.metodo}</div>}
                {notaImp && <div style={{ ...notaBoxStyle, fontSize: 10.5, color: "#000", border: "1.5px solid #000" }}><b>Nota importante:</b> {notaImp}</div>}
                <div className="hwp-t-line" />
                <div style={{ textAlign: "center" }}>¡Gracias por su preferencia!</div>
                <div style={{ textAlign: "center", marginTop: 8 }}><canvas ref={printQrRef}></canvas></div>
                <div className="hwp-t-warranty">
                  <b>Importante:</b> garantía equipos nuevos 2 años, refurbished 1 mes. Instalación: 3 meses. No cubre picos eléctricos, mal manejo por el cliente/terceros ni sello de garantía alterado. Gracias por su comprensión.
                </div>
              </div>
            )}
          </div>,
          document.body
        )}

        <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
          <button className="hw-btn" style={{ flex: "1 1 100%", justifyContent: "center" }} onClick={() => {
            const cache = pdfCacheRef.current && pdfCacheRef.current.formato === formato ? pdfCacheRef.current.pdf : null;
            compartirComoPDF(printPaperRef.current, `${esFactura ? "factura" : "cotizacion"}-${doc.numero}`, formato, `${esFactura ? "Factura" : "Cotización"} ${doc.numero}`, cache);
          }}>
            <Share2 size={15} /> Compartir PDF{!pdfListo && <span style={{ fontSize: 11, opacity: 0.75, marginLeft: 4 }}>(preparando...)</span>}
          </button>
          <button className="hw-btn ghost" style={{ flex: 1, justifyContent: "center" }} onClick={() => guardarComoPDF(printPaperRef.current, `${esFactura ? "factura" : "cotizacion"}-${doc.numero}`, formato)}>
            <Download size={15} /> Guardar PDF
          </button>
          <button className="hw-btn ghost" style={{ flex: 1, justifyContent: "center" }} onClick={() => triggerPrint(formato)}>
            <Printer size={15} /> Imprimir
          </button>
        </div>
        <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 8, textAlign: "center" }}>
          "Compartir PDF" abre el menú para enviarlo directo por WhatsApp, correo, etc. "Guardar PDF" lo descarga a tu dispositivo. "Imprimir" abre el diálogo de tu impresora física.
        </div>
      </div>
    </div>
  );
}

// Espera (hasta ~8 segundos) a que una factura recién creada ya exista en la base de datos.
async function esperarFacturaGuardada(id) {
  for (let i = 0; i < 20; i++) {
    const { data } = await supabase.from("facturas").select("id").eq("id", id).maybeSingle();
    if (data) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

function Facturacion({ facturas, setFacturas, clientes, productos, setProductos, negocio, miEmail, cuentasBancarias = [], movimientosBancarios = [], setMovimientosBancarios, abonosPagos = [], setAbonosPagos }) {
  const [intentadoFac, setIntentadoFac] = useState(false);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [printDoc, setPrintDoc] = useState(null);
  const [clienteId, setClienteId] = useState("");
  const [metodo, setMetodo] = useState("Transferencia");
  const [estadoPago, setEstadoPago] = useState("Pagada");
  const [aplicaItbis, setAplicaItbis] = useState(true);
  const [tipoComprobante, setTipoComprobante] = useState("Consumidor Final");
  const [fechaFactura, setFechaFactura] = useState(new Date().toISOString().slice(0, 10));
  const [ncfManualTexto, setNcfManualTexto] = useState("");
  const [items, setItems] = useState([{ nombre: "", cantidad: 1, precio: 0 }]);
  const [filtroCorte, setFiltroCorte] = useState("todos");
  const [busqFact, setBusqFact] = useState("");
  const [avancePct, setAvancePct] = useState("80");
  const [avanceMontoManual, setAvanceMontoManual] = useState("");
  const [notaImportante, setNotaImportante] = useState("");
  const [descPct, setDescPct] = useState("");
  const tasaUsdFac = Number(negocio.tasaDolar) || 0;
  const itemsBase = items.filter((i) => i.nombre);
  const subBruto = calcTotal(itemsBase, aplicaItbis).sub;
  const pctDescNum = Math.min(Math.max(Number(descPct) || 0, 0), 100);
  const descMonto = Math.round(subBruto * pctDescNum) / 100;
  // El descuento se guarda como una línea negativa: así el ITBIS, los reportes, los abonos y la impresión lo respetan solos.
  const itemsConDesc = descMonto > 0 ? [...itemsBase, { nombre: "DESCUENTO " + pctDescNum + "%", cantidad: 1, precio: -descMonto, esDescuento: true, descPct: pctDescNum }] : itemsBase;
  const totals = calcTotal(itemsConDesc, aplicaItbis);
  // Avance (adelanto): por defecto el 80 % del total, o el monto exacto que se escriba.
  const avanceCalc = Math.round(totals.total * (Number(avancePct) || 0)) / 100;
  const montoAvanceNum = avanceMontoManual !== "" ? Number(avanceMontoManual) || 0 : avanceCalc;
  const avanceMontoMostrado = avanceMontoManual !== "" ? avanceMontoManual : (avanceCalc ? avanceCalc.toFixed(2) : "");
  // Muestra el número con comas de miles (61,682.85) mientras se escribe.
  const fmtMonto = (raw) => {
    if (raw === "" || raw == null) return "";
    const [ent, dec] = String(raw).split(".");
    const entFmt = (ent || "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return dec !== undefined ? entFmt + "." + dec : entFmt;
  };
  const pctReal = totals.total > 0 ? Math.round((montoAvanceNum / totals.total) * 10000) / 100 : 0;
  const pctMostrado = avanceMontoManual !== "" ? String(pctReal) : avancePct;
  const pagadoEdicion = editingId ? abonosPagos.filter((a) => a.facturaId === editingId).reduce((s, a) => s + Number(a.monto), 0) : 0;

  function abrirNueva() {
    setIntentadoFac(false);
    setEditingId(null);
    setFechaFactura(new Date().toISOString().slice(0, 10));
    setClienteId("");
    setMetodo("Transferencia");
    setEstadoPago("Pagada");
    setAvancePct("80");
    setAvanceMontoManual("");
    setAplicaItbis(true);
    setNotaImportante("");
    setTipoComprobante("Consumidor Final");
    setNcfManualTexto("");
    setItems([{ nombre: "", cantidad: 1, precio: 0 }]);
    setDescPct("");
    setOpen(true);
  }

  function abrirEdicion(f) {
    setIntentadoFac(false);
    setEditingId(f.id);
    setFechaFactura(f.fecha || new Date().toISOString().slice(0, 10));
    setClienteId(f.clienteId || clientes.find((c) => c.nombre === f.clienteNombre)?.id || "");
    setMetodo(f.metodo);
    setEstadoPago(f.estado === "Pendiente" ? "Pendiente" : f.estado === "Abonada" ? "Abonada" : "Pagada");
    setAplicaItbis(f.aplicaItbis !== false);
    setNotaImportante(f.notaImportante || "");
    setTipoComprobante(f.tipoComprobante || "Consumidor Final");
    setNcfManualTexto(f.ncfManual ? f.ncf : "");
    const lineaDesc = (f.items || []).find((i) => i.esDescuento);
    setDescPct(lineaDesc ? String(lineaDesc.descPct || "") : "");
    setItems((f.items || []).filter((i) => !i.esDescuento));
    setOpen(true);
  }

  function guardar() {
    setIntentadoFac(true);
    const cliente = clientes.find((c) => c.id === clienteId);
    if (!cliente) { alert("Selecciona el cliente antes de guardar la factura."); return; }
    if (items.every((i) => !i.nombre)) { alert("Agrega al menos un producto o servicio."); return; }
    if (!fechaFactura) { alert("Elige la fecha de la factura."); return; }
    if (fechaFactura > new Date().toISOString().slice(0, 10)) { alert("La fecha de la factura no puede ser futura."); return; }
    const esManual = tipoComprobante !== "Consumidor Final" && tipoComprobante !== "Factura de Consumo";
    if (esManual && !ncfManualTexto.trim()) { alert("Escribe el número de comprobante para este tipo de factura."); return; }
    if (editingId) {
      const original = facturas.find((f) => f.id === editingId);
      const itemsFinales = itemsConDesc;
      const estadoFinal = original?.estado === "Anulada" || original?.estado === "Abonada" ? original.estado : estadoPago;
      setFacturas(facturas.map((f) => (f.id === editingId ? {
        ...f, fecha: fechaFactura, clienteId: cliente.id, clienteNombre: cliente.nombre, items: itemsFinales, metodo,
        estado: estadoFinal, aplicaItbis, notaImportante: notaImportante.trim(),
        tipoComprobante, ncfManual: esManual, ncf: esManual ? ncfManualTexto.trim() : f.ncf,
      } : f)));
      // Mantiene sincronizado el movimiento automático en Bancos: lo agrega si ahora
      // corresponde (transferencia + pagada) y antes no existía, lo actualiza si el
      // monto cambió, o lo quita si ya no corresponde (cambió el método o el estado).
      if (setMovimientosBancarios) {
        const totalFactura = calcTotal(itemsFinales, aplicaItbis).total;
        const movExistente = movimientosBancarios.find((m) => m.facturaId === editingId && m.tipo === "Pago de factura (transferencia)");
        const corresponde = metodo === "Transferencia" && estadoFinal === "Pagada" && !abonosPagos.some((a) => a.facturaId === editingId);
        if (corresponde && !movExistente) {
          const cuentaPred = cuentasBancarias.find((c) => c.esPredeterminada) || cuentasBancarias.find((c) => !esCuentaCredito(c));
          if (cuentaPred) {
            setMovimientosBancarios([...movimientosBancarios, {
              id: uid(), cuentaId: cuentaPred.id, tipo: "Pago de factura (transferencia)", monto: totalFactura,
              descripcion: `Factura ${esManual ? ncfManualTexto.trim() : original?.ncf} · ${cliente.nombre}`, fechaHora: new Date().toISOString(), facturaId: editingId,
            }]);
          } else {
            alert("La factura se guardó, pero no se pudo abonar en Bancos porque todavía no tienes ninguna cuenta bancaria creada. Ve a la opción \"Bancos\" y crea una cuenta (puedes marcarla como \"Predeterminada\").");
          }
        } else if (corresponde && movExistente && Number(movExistente.monto) !== totalFactura) {
          setMovimientosBancarios(movimientosBancarios.map((m) => (m.id === movExistente.id ? { ...m, monto: totalFactura } : m)));
        } else if (!corresponde && movExistente) {
          setMovimientosBancarios(movimientosBancarios.filter((m) => m.id !== movExistente.id));
        }
      }
    } else {
      let montoAvance = 0;
      if (estadoPago === "Abonada") {
        const totalAv = calcTotal(itemsConDesc, aplicaItbis).total;
        montoAvance = montoAvanceNum;
        if (!(montoAvance > 0) || montoAvance >= totalAv - 0.009) {
          alert("El avance debe ser mayor que cero y menor que el total de la factura (" + money(totalAv) + ").");
          return;
        }
      }
      const nueva = {
        id: uid(), ncf: esManual ? ncfManualTexto.trim() : nextNcf(facturas), clienteId: cliente.id, clienteNombre: cliente.nombre,
        fecha: fechaFactura, creadoEn: new Date().toISOString(), items: itemsConDesc, metodo, estado: estadoPago, abono: 0, aplicaItbis, notaImportante: notaImportante.trim(),
        tipoComprobante, ncfManual: esManual,
      };
      setFacturas([...facturas, nueva]);
      // Avance (adelanto): se registra como el primer abono de la factura. Si fue por transferencia,
      // también entra a la cuenta bancaria predeterminada.
      if (estadoPago === "Abonada" && setAbonosPagos) {
        const abonoInicial = { id: uid(), facturaId: nueva.id, monto: montoAvance, fecha: fechaFactura, metodo, nota: "Avance inicial" };
        let movInicial = null;
        if (metodo === "Transferencia" && setMovimientosBancarios) {
          const cuentaAv = cuentasBancarias.find((c) => c.esPredeterminada) || cuentasBancarias.find((c) => !esCuentaCredito(c));
          if (cuentaAv) {
            movInicial = {
              id: uid(), cuentaId: cuentaAv.id, tipo: "Abono de factura (transferencia)", monto: montoAvance,
              descripcion: `Avance factura ${nueva.ncf} · ${nueva.clienteNombre}`, fechaHora: new Date().toISOString(), facturaId: nueva.id,
            };
          } else {
            alert("La factura y el avance se guardaron, pero no se pudo registrar en Bancos porque todavía no tienes ninguna cuenta bancaria creada.");
          }
        }
        // El avance se guarda DESPUÉS de que la factura ya exista en la base de datos
        // (si no, la base de datos rechaza el abono porque su factura todavía no está).
        esperarFacturaGuardada(nueva.id).then((ok) => {
          if (!ok) {
            alert("La factura se guardó, pero el avance no se pudo registrar a tiempo. Regístralo en la opción Abonos (monto: " + money(montoAvance) + ").");
            return;
          }
          setAbonosPagos((prev) => [...prev, abonoInicial]);
          if (movInicial) setMovimientosBancarios((prev) => [...prev, movInicial]);
        });
      }
      // Si se paga por transferencia y ya está pagada, se abona sola a la cuenta
      // bancaria marcada como predeterminada — así no hay que registrarlo dos veces.
      if (metodo === "Transferencia" && estadoPago === "Pagada" && setMovimientosBancarios) {
        const cuentaPred = cuentasBancarias.find((c) => c.esPredeterminada) || cuentasBancarias.find((c) => !esCuentaCredito(c));
        if (cuentaPred) {
          const totalFactura = calcTotal(nueva.items, nueva.aplicaItbis).total;
          setMovimientosBancarios([...movimientosBancarios, {
            id: uid(), cuentaId: cuentaPred.id, tipo: "Pago de factura (transferencia)", monto: totalFactura,
            descripcion: `Factura ${nueva.ncf} · ${nueva.clienteNombre}`, fechaHora: new Date().toISOString(), facturaId: nueva.id,
          }]);
        } else {
          alert("La factura se guardó, pero no se pudo abonar en Bancos porque todavía no tienes ninguna cuenta bancaria creada. Ve a la opción \"Bancos\" y crea una cuenta (puedes marcarla como \"Predeterminada\").");
        }
      }
    }
    setOpen(false);
    setEditingId(null);
  }

  function anular(id) {
    setFacturas(facturas.map((f) => (f.id === id ? { ...f, estado: "Anulada" } : f)));
  }

  function abrirImpresion(f) {
    const cliente = clientes.find((c) => c.id === f.clienteId);
    const totalF = calcTotal(f.items, f.aplicaItbis).total;
    const pagadoF = abonosPagos.filter((a) => a.facturaId === f.id).reduce((s, a) => s + Number(a.monto), 0);
    const conAvanceF = (f.estado === "Pendiente" || f.estado === "Abonada") && pagadoF > 0 && totalF - pagadoF > 0.009;
    setPrintDoc({ tipo: "Factura", avance: conAvanceF ? pagadoF : 0, saldoPendiente: conAvanceF ? totalF - pagadoF : 0, numero: f.ncf, fecha: f.fecha, clienteNombre: f.clienteNombre, clienteNegocio: cliente?.negocio, clienteRnc: cliente?.rnc, clienteTelefono: cliente?.telefono, clienteCorreo: cliente?.correo, clienteDireccion: cliente?.direccion, items: f.items, metodo: f.metodo, tipoComprobante: f.tipoComprobante, aplicaItbis: f.aplicaItbis, notaImportante: f.notaImportante, creadoEn: f.creadoEn, atendidoPor: nombreUsuario(miEmail) });
  }

  function whatsappFactura(f) {
    const cliente = clientes.find((c) => c.id === f.clienteId) || clientes.find((c) => c.nombre === f.clienteNombre);
    const total = calcTotal(f.items, f.aplicaItbis).total;
    const pagadoW = abonosPagos.filter((a) => a.facturaId === f.id).reduce((s, a) => s + Number(a.monto), 0);
    const avanceTxt = (f.estado === "Pendiente" || f.estado === "Abonada") && pagadoW > 0 && total - pagadoW > 0.009
      ? `\nAvance a total de factura: ${money(pagadoW)}\nSaldo pendiente: ${money(total - pagadoW)}` : "";
    const mensaje = `Hola ${f.clienteNombre}, le compartimos su factura ${f.ncf} de ${negocio.nombre}.\nFecha: ${fmtFecha(f.fecha)}\nTotal: ${money(total)}${avanceTxt}\nMétodo de pago: ${f.metodo}\n\n¡Gracias por su preferencia!`;
    enviarWhatsApp(cliente?.telefono, mensaje);
  }

  // Igual que en Gastos, las facturas se agrupan en "cortes" mensuales que cierran
  // el día DIA_CORTE de cada mes, calculado al vuelo desde la fecha de cada
  // factura — así aplica automáticamente a todas las facturas ya registradas.
  const periodoActualFact = obtenerPeriodoCorte(new Date().toISOString().slice(0, 10));
  const facturasValidas = facturas.filter((f) => f.estado !== "Anulada");
  const totalCorteActualFact = facturasValidas
    .filter((f) => obtenerPeriodoCorte(f.fecha)?.key === periodoActualFact?.key)
    .reduce((s, f) => s + calcTotal(f.items, f.aplicaItbis).total, 0);

  const cortesFactMap = {};
  facturasValidas.forEach((f) => {
    const periodo = obtenerPeriodoCorte(f.fecha);
    if (!periodo) return;
    if (!cortesFactMap[periodo.key]) cortesFactMap[periodo.key] = { ...periodo, total: 0, cantidad: 0 };
    cortesFactMap[periodo.key].total += calcTotal(f.items, f.aplicaItbis).total;
    cortesFactMap[periodo.key].cantidad += 1;
  });
  const cortesFact = Object.values(cortesFactMap).sort((a, b) => b.key.localeCompare(a.key));

  const facturasFiltradas = (filtroCorte === "todos" ? facturas : facturas.filter((f) => obtenerPeriodoCorte(f.fecha)?.key === filtroCorte))
    .filter((f) => coincideBusqueda(`${f.ncf} ${f.ncf}${secuenciaCompacta(f.creadoEn)} ${f.clienteNombre}`, busqFact));

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Facturación</div><div className="hw-sub">{facturas.length} facturas registradas · Factura de Consumo (NCF B02)</div></div>
      </div>

      <div className="hw-grid" style={{ marginBottom: 16 }}>
        <div className="hw-card">
          <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--accent-soft)" }}><FileText size={17} color="var(--accent2)" /></div></div>
          <div className="hw-kpi-label">Facturado en el corte actual</div>
          <div className="hw-kpi-value">{money(totalCorteActualFact)}</div>
          <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 2 }}>{periodoActualFact?.label}</div>
        </div>
        <div role="button" tabIndex={0} onClick={abrirNueva} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrirNueva(); } }}
          className="hw-card hw-card-accion" style={{ cursor: "pointer" }}>
          <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--accent-soft)" }}><Plus size={17} color="var(--accent)" /></div></div>
          <div className="hw-kpi-label" style={{ color: "var(--muted)" }}>Registrar</div>
          <div className="hw-kpi-value" style={{ color: "var(--accent)", fontSize: 18 }}>Nueva factura</div>
          <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 2 }}>Próximo NCF {nextNcf(facturas)}</div>
        </div>
      </div>

      <div className="hw-panel" style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 700, padding: "12px 14px 4px" }}>Cortes mensuales (cierran el día {DIA_CORTE} de cada mes)</div>
        <table className="hw-table">
          <thead><tr><th>Período</th><th>Facturas</th><th>Total</th><th></th></tr></thead>
          <tbody>
            {cortesFact.map((c) => (
              <tr key={c.key}>
                <td>{c.label} {c.key === periodoActualFact?.key && <span className="hw-badge blue" style={{ marginLeft: 6 }}>Actual</span>}</td>
                <td>{c.cantidad}</td>
                <td>{money(c.total)}</td>
                <td>
                  <button className="hw-btn ghost small" onClick={() => setFiltroCorte(c.key)}>Ver facturas</button>
                </td>
              </tr>
            ))}
            {cortesFact.length === 0 && <tr><td colSpan={4} className="hw-empty">Aún no hay cortes para mostrar</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="hw-panel">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px 4px", flexWrap: "wrap", gap: 8 }}>
          <div style={{ fontWeight: 700 }}>
            {filtroCorte === "todos" ? "Todas las facturas" : `Facturas del corte: ${cortesFactMap[filtroCorte]?.label || filtroCorte}`}
          </div>
          {filtroCorte !== "todos" && <button className="hw-btn ghost small" onClick={() => setFiltroCorte("todos")}>Ver todas</button>}
        </div>
        <div className="hw-search" style={{ width: "calc(100% - 28px)", maxWidth: 620, margin: "6px 14px 10px" }}>
          <Search size={14} color="var(--muted)" />
          <input placeholder="Buscar factura por número (NCF) o cliente..." value={busqFact} onChange={(e) => setBusqFact(e.target.value)} />
          {busqFact && <button className="hw-btn ghost small" onClick={() => setBusqFact("")}>Limpiar</button>}
        </div>
        <table className="hw-table hw-t-facturas">
          <thead><tr><th>NCF</th><th>Cliente</th><th>Fecha</th><th>Método</th><th>Total</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {facturasFiltradas.slice().reverse().map((f) => {
              const t = calcTotal(f.items, f.aplicaItbis);
              return (
                <tr key={f.id}>
                  <td><span className="hw-ncf-stub">{f.ncf}</span></td>
                  <td>{f.clienteNombre}</td>
                  <td>{fmtFecha(f.fecha)}</td>
                  <td>{f.metodo}</td>
                  <td>{money(t.total)}</td>
                  <td><EstadoBadge estado={f.estado} /></td>
                  <td style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button className="hw-btn soft-blue small" onClick={() => abrirImpresion(f)}><Eye size={12} /> Ver</button>
                    <button className="hw-btn ghost small" onClick={() => abrirEdicion(f)}><Edit2 size={12} /> Editar</button>
                    <button className="hw-btn soft-blue small" onClick={() => abrirImpresion(f)}><Printer size={12} /> Imprimir</button>
                    <button className="hw-btn soft-green small" onClick={() => whatsappFactura(f)}><MessageCircle size={12} /> WhatsApp</button>
                    {f.estado !== "Anulada" && <button className="hw-btn soft-red small" onClick={() => anular(f.id)}>Anular</button>}
                  </td>
                </tr>
              );
            })}
            {facturasFiltradas.length === 0 && <tr><td colSpan={7} className="hw-empty">{busqFact ? "No se encontró ninguna factura con ese número o cliente" : "Sin facturas todavía"}</td></tr>}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="hw-modal-overlay">
          <div className="hw-modal pro hw-fac-azul" style={{ maxWidth: 1360 }} onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title"><FileText size={20} /> {editingId ? "Editar factura " + facturas.find((f) => f.id === editingId)?.ncf : <>Nueva factura · próximo NCF <span className="hw-mono">{nextNcf(facturas)}</span></>}</div><button className="hw-close" onClick={() => setOpen(false)}><X size={18} /></button></div>
            <div className="hw-pro-body">

              <div className="hw-sec">
                <div className="hw-sec-title"><FileText size={14} /> Comprobante y cliente</div>
                <div className="hw-sec-body fac-3">
            <FieldRow label="Tipo de comprobante">
              <select className="hw-select" value={tipoComprobante} onChange={(e) => setTipoComprobante(e.target.value)}>
                <option>Consumidor Final</option>
                <option>Factura de Consumo</option>
                <option>Factura Electrónica (e-CF 32 · Consumo)</option>
                <option>Factura de Régimen Especial (e-CF 44)</option>
                <option>Factura Gubernamental (e-CF 45)</option>
              </select>
            </FieldRow>
            {tipoComprobante !== "Consumidor Final" && tipoComprobante !== "Factura de Consumo" && (
              <FieldRow label="Número de comprobante (e-NCF) *">
                <input className="hw-input" placeholder={
                  tipoComprobante.includes("44") ? "Ej. E440000000001" :
                  tipoComprobante.includes("45") ? "Ej. E450000000001" : "Ej. E320000000001"
                } value={ncfManualTexto} onChange={(e) => setNcfManualTexto(e.target.value)} />
                <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 4 }}>Este número lo genera tu sistema de facturación electrónica (aún no está integrado aquí) — escríbelo manualmente por ahora.</div>
              </FieldRow>
            )}
                  <FieldRow label="Cliente / Negocio *">
                    <div className={intentadoFac && !clienteId ? "hw-falta-wrap" : ""}><SelectorCliente clientes={clientes} value={clienteId} onChange={setClienteId} /></div>
                  </FieldRow>
                  <FieldRow label="Fecha de la factura">
                    <input className="hw-input" type="date" max={new Date().toISOString().slice(0, 10)} value={fechaFactura} onChange={(e) => setFechaFactura(e.target.value)} />
                    {fechaFactura !== new Date().toISOString().slice(0, 10) && <div style={{ fontSize: 11.5, color: "#9A5B00", marginTop: 4 }}>Esta factura saldrá con la fecha {fmtFecha(fechaFactura)}, no con la de hoy.</div>}
                  </FieldRow>
                </div>
              </div>

              <div className="hw-sec">
                <div className="hw-sec-title"><Coins size={14} /> Pago e impuestos</div>
                <div className="hw-sec-body">
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
            <FieldRow label="Método de pago">
              <select className="hw-select" value={metodo} onChange={(e) => setMetodo(e.target.value)}>
                <option>Efectivo</option><option>Tarjeta</option><option>Transferencia</option>
              </select>
            </FieldRow>
            <FieldRow label="Estado de pago">
              <select className="hw-select" value={estadoPago} onChange={(e) => setEstadoPago(e.target.value)}>
                <option value="Pagada">Pagada (de contado)</option>
                <option value="Pendiente">Pendiente (a crédito)</option>
                {(!editingId || estadoPago === "Abonada") && <option value="Abonada">{editingId ? "Abonada (con avance)" : "Con avance (adelanto)"}</option>}
              </select>
            </FieldRow>
            <FieldRow label="ITBIS">
              <select className="hw-select" value={aplicaItbis ? "con" : "sin"} onChange={(e) => setAplicaItbis(e.target.value === "con")}>
                <option value="con">Con ITBIS (18%)</option>
                <option value="sin">Sin ITBIS (exento)</option>
              </select>
            </FieldRow>
                  </div>
            {estadoPago === "Abonada" && !editingId && (
              <FieldRow label="Avance (adelanto)">
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <input className="hw-input" type="number" min="1" max="99" style={{ width: 80 }} value={pctMostrado} onChange={(e) => { setAvancePct(e.target.value); setAvanceMontoManual(""); }} />
                  <span>%</span>
                  <span style={{ fontWeight: 600 }}>RD$</span>
                  <input
                    className="hw-input" type="text" inputMode="decimal" style={{ flex: 1, minWidth: 120 }} placeholder="Monto del avance"
                    value={fmtMonto(avanceMontoMostrado)}
                    onChange={(e) => {
                      let v = e.target.value.replace(/[^\d.]/g, "");
                      const i = v.indexOf(".");
                      if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/\./g, "").slice(0, 2);
                      setAvanceMontoManual(v);
                    }}
                  />
                </div>
                <div style={{ marginTop: 8, padding: "9px 12px", background: "var(--accent-soft)", borderRadius: 8, fontSize: 13.5, lineHeight: 1.6 }}>
                  <div><b>El cliente paga ahora:</b> {money(montoAvanceNum)} ({pctReal} %)</div>
                  <div><b>Queda pendiente:</b> {money(Math.max(totals.total - montoAvanceNum, 0))} ({Math.max(Math.round((100 - pctReal) * 100) / 100, 0)} %)</div>
                </div>
                <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 4 }}>El avance se registra con el método de pago de arriba.</div>
              </FieldRow>
            )}
            {estadoPago === "Abonada" && editingId && (
              <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 10 }}>
                Avance pagado: {money(pagadoEdicion)} · Saldo pendiente: {money(Math.max(totals.total - pagadoEdicion, 0))}. Para registrar más pagos use la opción <b>Abonos</b>.
              </div>
            )}
                </div>
              </div>

              <div className="hw-sec fac-full">
                <div className="hw-sec-title"><Package size={14} /> Productos / servicios</div>
                <div className="hw-sec-body">
                  <ItemsEditor items={items} setItems={setItems} productos={productos} setProductos={setProductos} />
                </div>
              </div>

              <div className="hw-fac-bottom">
                <div className="hw-fac-left">
              <div className="hw-sec">
                <div className="hw-sec-title"><ClipboardList size={14} /> Nota importante</div>
                <div className="hw-sec-body">
            <FieldRow label="Nota importante (opcional, sale en la factura)">
              <textarea className="hw-input" rows={3} value={notaImportante} onChange={(e) => setNotaImportante(e.target.value)} placeholder="Ej: El cliente entregó RD$ 25,000.00 como avance; el resto se acordó pagar en la entrega." />
            </FieldRow>
                </div>
              </div>


                  <FacturaInfoCard ncf={editingId ? (facturas.find((f) => f.id === editingId)?.ncf || "") : nextNcf(facturas)} total={totals.total} fecha={fechaFactura} negocio={negocio} />
                </div>
                <div className="hw-fac-right">
              <div className="hw-total-box" style={{ display: "block" }}>
                <div className="hw-tb-row"><span>Subtotal</span><span>{money(subBruto)}</span></div>
                <div className="hw-tb-row hw-tb-desc">
                  <span>Descuento</span>
                  <span className="hw-tb-pct"><input type="number" min="0" max="100" step="0.01" placeholder="0" value={descPct} onChange={(e) => setDescPct(e.target.value)} /><b>%</b></span>
                  <span className="hw-tb-monto">− {money(descMonto)}{tasaUsdFac > 0 && <small>US$ {(descMonto / tasaUsdFac).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</small>}</span>
                </div>
                <div className="hw-tb-row"><span>{aplicaItbis ? "ITBIS (18%)" : "ITBIS (exento)"}</span><span>{money(totals.itbis)}</span></div>
                <div className="hw-tb-total"><span className="lbl">Total</span><span className="val">{money(totals.total)}</span></div>
                {tasaUsdFac > 0 && <div className="hw-tb-usd">Equivalente: US$ {(totals.total / tasaUsdFac).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span>(tasa RD$ {tasaUsdFac.toLocaleString("es-DO", { minimumFractionDigits: 2 })})</span></div>}
              </div>

                  <div className="hw-fac-btns">
                    <button className="hw-btn hw-fac-cancel" style={{ flex: 1 }} onClick={() => setOpen(false)}>✕ Cancelar</button>
              <button className="hw-btn" style={{ flex: 1 }} onClick={guardar}>{editingId ? "Actualizar factura" : "Generar factura"}</button>
                  </div>
                  <FacturaCodigoBarras ncf={editingId ? (facturas.find((f) => f.id === editingId)?.ncf || "") : nextNcf(facturas)} />
                </div>
              </div>
              <div className="hw-fac-pie">Henriquez Systems Suite - Sistema de Facturación &amp; Gestión<br />Ing. Henriquez 849-393-6337</div>
            </div>
          </div>
        </div>
      )}
      <PrintPreview doc={printDoc} onClose={() => setPrintDoc(null)} negocio={negocio} productos={productos} />
    </div>
  );
}

function montoEnLetras(n) {
  const U = ["cero","uno","dos","tres","cuatro","cinco","seis","siete","ocho","nueve","diez","once","doce","trece","catorce","quince","dieciséis","diecisiete","dieciocho","diecinueve","veinte","veintiuno","veintidós","veintitrés","veinticuatro","veinticinco","veintiséis","veintisiete","veintiocho","veintinueve"];
  const D = ["","","","treinta","cuarenta","cincuenta","sesenta","setenta","ochenta","noventa"];
  const C = ["","ciento","doscientos","trescientos","cuatrocientos","quinientos","seiscientos","setecientos","ochocientos","novecientos"];
  const menos1000 = (x) => {
    if (x === 0) return "";
    if (x === 100) return "cien";
    let t = "";
    const c = Math.floor(x / 100), r = x % 100;
    if (c) t += C[c] + (r ? " " : "");
    if (r < 30) t += r ? U[r] : "";
    else { const d = Math.floor(r / 10), u = r % 10; t += D[d] + (u ? " y " + U[u] : ""); }
    return t;
  };
  const entero = (x) => {
    if (x === 0) return "cero";
    const mm = Math.floor(x / 1000000), mil = Math.floor((x % 1000000) / 1000), r = x % 1000;
    let t = "";
    if (mm) t += (mm === 1 ? "un millón" : menos1000(mm).replace(/uno$/, "un").replace(/veintiun$/, "veintiún") + " millones") + ((mil || r) ? " " : "");
    if (mil) t += (mil === 1 ? "mil" : menos1000(mil).replace(/uno$/, "un").replace(/veintiun$/, "veintiún") + " mil") + (r ? " " : "");
    if (r) t += menos1000(r);
    return t;
  };
  const v = Math.max(Number(n) || 0, 0);
  const ent = Math.floor(v + 1e-9), cent = Math.round((v - ent) * 100);
  const txt = entero(ent);
  return txt.charAt(0).toUpperCase() + txt.slice(1) + " " + String(cent).padStart(2, "0") + "/100 Pesos Dominicanos.";
}

function useFacturaAdorno({ ncf, total, fecha, negocio }) {
  const qrRef = useRef(null);
  const ref = useMemo(() => {
    let h = 0; const base = String(ncf) + "|" + Math.round(total * 100);
    for (let i = 0; i < base.length; i++) h = (h * 31 + base.charCodeAt(i)) >>> 0;
    return [24, 16, 8, 0].map((sh) => ((h >>> sh) & 255).toString(16).toUpperCase().padStart(2, "0")).join("-");
  }, [ncf, total]);
  useEffect(() => {
    if (qrRef.current) QRCode.toCanvas(qrRef.current, `${negocio.nombre} | ${ncf} | ${ref}`, { width: 96, margin: 1 }, () => {});
  }, [ncf, ref, negocio.nombre]);
  return { qrRef, ref, letras: montoEnLetras(total), fechaTxt: fmtFecha(fecha) };
}

function FacturaInfoCard({ ncf, total, fecha, negocio }) {
  const a = useFacturaAdorno({ ncf, total, fecha, negocio });
  return (
    <div className="hw-fac-info">
      <div className="hw-fac-info-top">
        <div className="hw-fac-qr"><canvas ref={a.qrRef}></canvas></div>
        <div className="hw-fac-info-txt">
          <div><b>Son:</b> {a.letras}</div>
          <div><b>Código de referencia:</b> {a.ref}</div>
          <div><b>Fecha de emisión:</b> {a.fechaTxt}</div>
        </div>
      </div>
      <div className="hw-fac-ley">
        <b>ESTA FACTURA CONTRIBUYE AL DESARROLLO DEL PAÍS. EL USO ILÍCITO DE ÉSTA SERÁ SANCIONADO DE ACUERDO A LA LEY.</b>
        <span>Ley No. 11-92 (Código Tributario) y Ley No. 358-05 de Protección de los Derechos del Consumidor: el proveedor debe brindar atención sin discriminación, con respeto, calidez y cordialidad a los usuarios y consumidores.</span>
      </div>
    </div>
  );
}

function FacturaCodigoBarras({ ncf }) {
  const barRef = useRef(null);
  const ahora = new Date();
  const sello = ahora.getFullYear() + "-" + String(ahora.getMonth() + 1).padStart(2, "0") + "-" + String(ahora.getDate()).padStart(2, "0") + " " + String(ahora.getHours()).padStart(2, "0") + ":" + String(ahora.getMinutes()).padStart(2, "0");
  useEffect(() => {
    if (barRef.current) { try { JsBarcode(barRef.current, String(ncf), { format: "CODE128", width: 1.6, height: 46, displayValue: false, margin: 0, lineColor: "#3B4A63" }); } catch (e) {} }
  }, [ncf]);
  return (<div className="hw-fac-barras"><svg ref={barRef}></svg><div>{sello}</div></div>);
}

function nextCot(cotizaciones) {
  const nums = cotizaciones.map((c) => parseInt(c.numero.replace("COT-", ""), 10)).filter((n) => !isNaN(n));
  const max = nums.length ? Math.max(...nums) : 197;
  return "COT-" + String(max + 1).padStart(4, "0");
}

function nextCotSup(cotizaciones) {
  const nums = cotizaciones.map((c) => String(c.numero || "")).filter((n) => n.startsWith("SUP-")).map((n) => parseInt(n.replace("SUP-", ""), 10)).filter((n) => !isNaN(n));
  const max = nums.length ? Math.max(...nums) : 0;
  return "SUP-" + String(max + 1).padStart(4, "0");
}

function coincideBusqueda(texto, consulta) {
  const q = String(consulta || "").trim().toLowerCase();
  if (!q) return true;
  return String(texto || "").toLowerCase().includes(q);
}

function Cotizaciones({ cotizaciones, setCotizaciones, clientes, productos, setProductos, setFacturas, setTab, negocio, miEmail }) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [printDoc, setPrintDoc] = useState(null);
  const [clienteId, setClienteId] = useState("");
  const [items, setItems] = useState([{ nombre: "", cantidad: 1, precio: 0 }]);
  const [aplicaItbis, setAplicaItbis] = useState(true);
  const [conAvanceCot, setConAvanceCot] = useState(false);
  const [avancePctCot, setAvancePctCot] = useState("80");
  const [busqCot, setBusqCot] = useState("");
  const [esSuplidor, setEsSuplidor] = useState(false);
  const [suplidorNombre, setSuplidorNombre] = useState("");
  const [filtroTipoCot, setFiltroTipoCot] = useState("todas");
  const totals = calcTotal(items.filter((i) => i.nombre), aplicaItbis);
  const [avanceMontoCot, setAvanceMontoCot] = useState("");
  const pctCotPorcentaje = Math.min(Math.max(Number(avancePctCot) || 0, 0), 99.99);
  // Avance: el monto exacto que se escriba, o si no, el porcentaje del total
  const avanceCotMonto = avanceMontoCot !== "" ? Math.min(Number(avanceMontoCot) || 0, totals.total) : Math.round(totals.total * pctCotPorcentaje) / 100;
  const pctCotNum = totals.total > 0 ? Math.round((avanceCotMonto / totals.total) * 10000) / 100 : 0;
  const fmtMontoCot = (raw) => {
    if (raw === "" || raw == null) return "";
    const [ent, dec] = String(raw).split(".");
    const entFmt = (ent || "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return dec !== undefined ? entFmt + "." + dec : entFmt;
  };
  // Avance de una cotización ya guardada: monto exacto si lo tiene, si no el porcentaje
  const avanceDeCot = (c, tot) => (Number(c.avanceMonto) > 0 ? Math.min(Number(c.avanceMonto), tot) : Number(c.avancePct) > 0 ? Math.round(tot * Number(c.avancePct)) / 100 : 0);

  function abrirNueva(suplidor = false) {
    setEditingId(null);
    setEsSuplidor(suplidor === true);
    setSuplidorNombre("");
    setClienteId("");
    setAplicaItbis(true);
    setConAvanceCot(false);
    setAvancePctCot("80");
    setAvanceMontoCot("");
    setItems([{ nombre: "", cantidad: 1, precio: 0 }]);
    setOpen(true);
  }

  function abrirEdicion(c) {
    setEditingId(c.id);
    setEsSuplidor(c.esSuplidor === true);
    setSuplidorNombre(c.esSuplidor === true ? c.clienteNombre : "");
    setClienteId(clientes.find((cl) => cl.nombre === c.clienteNombre)?.id || "");
    setItems(c.items);
    setAplicaItbis(c.aplicaItbis !== false);
    setConAvanceCot(Number(c.avancePct) > 0);
    setAvancePctCot(Number(c.avancePct) > 0 ? String(c.avancePct) : "80");
    setAvanceMontoCot(Number(c.avanceMonto) > 0 ? String(c.avanceMonto) : "");
    setOpen(true);
  }

  function guardar() {
    const cliente = esSuplidor ? { nombre: suplidorNombre.trim().toUpperCase() } : clientes.find((c) => c.id === clienteId);
    if (esSuplidor && !cliente.nombre) { alert("Escribe el nombre del suplidor antes de guardar la cotización."); return; }
    if (!cliente) { alert("Selecciona el cliente antes de guardar la cotización."); return; }
    if (items.every((i) => !i.nombre)) { alert("Agrega al menos un producto o servicio."); return; }
    if (conAvanceCot && !(avanceCotMonto > 0)) { alert("Escribe el porcentaje o el monto del avance."); return; }
    if (editingId) {
      setCotizaciones(cotizaciones.map((c) => (c.id === editingId ? { ...c, clienteNombre: cliente.nombre, items: items.filter((i) => i.nombre), aplicaItbis, avancePct: conAvanceCot ? pctCotNum : 0, avanceMonto: conAvanceCot && avanceMontoCot !== "" ? avanceCotMonto : 0 } : c)));
    } else {
      setCotizaciones([...cotizaciones, {
        id: uid(), numero: esSuplidor ? nextCotSup(cotizaciones) : nextCot(cotizaciones), clienteNombre: cliente.nombre, ...(esSuplidor ? { esSuplidor: true } : {}),
        fecha: new Date().toISOString().slice(0, 10), creadoEn: new Date().toISOString(), items: items.filter((i) => i.nombre), aplicaItbis, avancePct: conAvanceCot ? pctCotNum : 0, avanceMonto: conAvanceCot && avanceMontoCot !== "" ? avanceCotMonto : 0, estado: esSuplidor ? "Recibida" : "Pendiente",
      }]);
    }
    setOpen(false);
    setEditingId(null);
  }

  function marcar(id, estado) {
    setCotizaciones(cotizaciones.map((c) => (c.id === id ? { ...c, estado } : c)));
  }

  function convertir(c) {
    setFacturas((prev) => [...prev, {
      id: uid(), ncf: nextNcf(prev), clienteId: null, clienteNombre: c.clienteNombre,
      fecha: new Date().toISOString().slice(0, 10), creadoEn: new Date().toISOString(), items: c.items, aplicaItbis: c.aplicaItbis !== false, metodo: "Efectivo", estado: "Pagada", abono: 0,
    }]);
    marcar(c.id, "Aprobada");
    setTab("facturacion");
  }

  function eliminarCotizacion(c) {
    const total = calcTotal(c.items, c.aplicaItbis).total;
    const aviso = c.estado === "Aprobada" ? "\n\nOjo: esta cotización ya fue aprobada y se convirtió en factura. La factura NO se borra, solo esta cotización." : "";
    if (!window.confirm(`¿Eliminar la cotización ${c.numero} de ${c.clienteNombre} por ${money(total)}?\n\nEsta acción no se puede deshacer.${aviso}`)) return;
    setCotizaciones(cotizaciones.filter((x) => x.id !== c.id));
  }

  function abrirImpresion(c) {
    const cliente = clientes.find((cl) => cl.nombre === c.clienteNombre);
    const totC = calcTotal(c.items, c.aplicaItbis).total;
    const avC = avanceDeCot(c, totC);
    setPrintDoc({ tipo: "Cotización", avance: avC, saldoPendiente: avC > 0 ? totC - avC : 0, numero: c.numero, fecha: c.fecha, clienteNombre: c.clienteNombre, clienteNegocio: cliente?.negocio, clienteRnc: cliente?.rnc, clienteTelefono: cliente?.telefono, clienteCorreo: cliente?.correo, clienteDireccion: cliente?.direccion, items: c.items, aplicaItbis: c.aplicaItbis, creadoEn: c.creadoEn, atendidoPor: nombreUsuario(miEmail) });
  }

  function whatsappCotizacion(c) {
    const cliente = clientes.find((cl) => cl.nombre === c.clienteNombre);
    const total = calcTotal(c.items, c.aplicaItbis).total;
    const avW = avanceDeCot(c, total);
    const avTxt = avW > 0 ? `\nAvance requerido (${Math.round((avW / total) * 1000) / 10}%): ${money(avW)}\nSaldo restante: ${money(total - avW)}` : "";
    const mensaje = `Hola ${c.clienteNombre}, le compartimos su cotización ${c.numero} de ${negocio.nombre}.\nFecha: ${fmtFecha(c.fecha)}\nTotal: ${money(total)}${avTxt}\nValidez: 15 días\n\nQuedamos atentos a su aprobación.`;
    enviarWhatsApp(cliente?.telefono, mensaje);
  }

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Cotizaciones</div><div className="hw-sub">{cotizaciones.filter((c) => c.esSuplidor !== true).length} cotizaciones registradas{cotizaciones.some((c) => c.esSuplidor === true) ? ` · ${cotizaciones.filter((c) => c.esSuplidor === true).length} de suplidores` : ""}</div></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="hw-btn soft-blue" onClick={() => abrirNueva(true)}><Plus size={15} /> Cotización de suplidor</button>
          <button className="hw-btn" onClick={() => abrirNueva(false)}><Plus size={15} /> Nueva cotización</button>
        </div>
      </div>

      <div className="hw-panel">
        <div className="hw-search" style={{ width: "calc(100% - 28px)", maxWidth: 620, margin: "12px 14px 10px" }}>
          <Search size={14} color="var(--muted)" />
          <input placeholder="Buscar cotización por número o cliente..." value={busqCot} onChange={(e) => setBusqCot(e.target.value)} />
          {busqCot && <button className="hw-btn ghost small" onClick={() => setBusqCot("")}>Limpiar</button>}
        </div>
        <div style={{ margin: "0 14px 10px" }}>
          <select className="hw-select" style={{ maxWidth: 240 }} value={filtroTipoCot} onChange={(e) => setFiltroTipoCot(e.target.value)}>
            <option value="todas">Todas las cotizaciones</option>
            <option value="clientes">Solo de clientes</option>
            <option value="suplidores">Solo de suplidores</option>
          </select>
        </div>
        <table className="hw-table hw-t-cotizaciones">
          <thead><tr><th>No.</th><th>Cliente / Suplidor</th><th>Fecha</th><th>Total</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {cotizaciones.filter((c) => (filtroTipoCot === "suplidores" ? c.esSuplidor === true : filtroTipoCot === "clientes" ? c.esSuplidor !== true : true) && coincideBusqueda(`${c.numero} ${c.numero}${secuenciaCompacta(c.creadoEn)} ${c.clienteNombre} ${c.esSuplidor === true ? "suplidor" : ""}`, busqCot)).reverse().map((c) => {
              const t = calcTotal(c.items, c.aplicaItbis);
              return (
                <tr key={c.id} style={c.esSuplidor === true ? { background: "var(--blue-soft)" } : undefined}>
                  <td className="hw-mono">{c.numero}</td>
                  <td>{c.esSuplidor === true && <span className="hw-badge blue" style={{ marginRight: 6 }}>SUPLIDOR</span>}{c.clienteNombre}</td>
                  <td>{fmtFecha(c.fecha)}</td>
                  <td>{money(t.total)}</td>
                  <td><EstadoBadge estado={c.estado} /></td>
                  <td style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button className="hw-btn soft-blue small" onClick={() => abrirImpresion(c)}><Eye size={12} /> Ver</button>
                    <button className="hw-btn ghost small" onClick={() => abrirEdicion(c)}><Edit2 size={12} /> Editar</button>
                    <button className="hw-btn soft-blue small" onClick={() => abrirImpresion(c)}><Printer size={12} /> Imprimir</button>
                    {c.esSuplidor !== true && <button className="hw-btn soft-green small" onClick={() => whatsappCotizacion(c)}><MessageCircle size={12} /> WhatsApp</button>}
                    {c.esSuplidor !== true && c.estado === "Pendiente" && (
                      <>
                        <button className="hw-btn soft-green small" onClick={() => convertir(c)}><Check size={12} /> Aprobar → Factura</button>
                        <button className="hw-btn soft-red small" onClick={() => marcar(c.id, "Rechazada")}>Rechazar</button>
                      </>
                    )}
                    <button className="hw-btn ghost small" title="Eliminar cotización" onClick={() => eliminarCotizacion(c)}><Trash2 size={12} /> Eliminar</button>
                  </td>
                </tr>
              );
            })}
            {cotizaciones.length === 0 && <tr><td colSpan={6} className="hw-empty">Sin cotizaciones todavía</td></tr>}
            {cotizaciones.length > 0 && busqCot && !cotizaciones.some((c) => coincideBusqueda(`${c.numero} ${c.numero}${secuenciaCompacta(c.creadoEn)} ${c.clienteNombre}`, busqCot)) && <tr><td colSpan={6} className="hw-empty">No se encontró ninguna cotización con ese número o cliente</td></tr>}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="hw-modal-overlay">
          <div className="hw-modal pro" onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title">{editingId ? (esSuplidor ? "Editar cotización de suplidor " : "Editar cotización ") + cotizaciones.find((c) => c.id === editingId)?.numero : esSuplidor ? "Cotización de suplidor · " + nextCotSup(cotizaciones) : "Nueva cotización · " + nextCot(cotizaciones)}</div><button className="hw-close" onClick={() => setOpen(false)}><X size={18} /></button></div>
            <div className="hw-pro-body">
              <div className="hw-sec"><div className="hw-sec-title"><Users size={14} /> {esSuplidor ? "Suplidor" : "Cliente"}</div><div className="hw-sec-body">
            {esSuplidor ? (
              <FieldRow label="Nombre del suplidor *">
                <input className="hw-input" value={suplidorNombre} onChange={(e) => setSuplidorNombre(e.target.value.toUpperCase())} placeholder="NOMBRE DEL SUPLIDOR" />
                <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 4 }}>Esta cotización es de un suplidor: queda marcada en azul y no se convierte en factura.</div>
              </FieldRow>
            ) : (
            <FieldRow label="Cliente *">
              <SelectorCliente clientes={clientes} value={clienteId} onChange={setClienteId} />
            </FieldRow>
            )}
              </div></div>
              <div className="hw-sec"><div className="hw-sec-title"><Coins size={14} /> ITBIS y avance</div><div className="hw-sec-body">
            <FieldRow label="ITBIS">
              <select className="hw-select" value={aplicaItbis ? "con" : "sin"} onChange={(e) => setAplicaItbis(e.target.value === "con")}>
                <option value="con">Con ITBIS (18%)</option>
                <option value="sin">Sin ITBIS (exento)</option>
              </select>
            </FieldRow>
            <FieldRow label="Avance requerido al cliente">
              <select className="hw-select" value={conAvanceCot ? "si" : "no"} onChange={(e) => setConAvanceCot(e.target.value === "si")}>
                <option value="no">Sin avance</option>
                <option value="si">Con avance (adelanto)</option>
              </select>
              {conAvanceCot && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <input className="hw-input" type="number" min="1" max="99" style={{ width: 80 }} value={avanceMontoCot !== "" ? String(pctCotNum) : avancePctCot} onChange={(e) => { setAvancePctCot(e.target.value); setAvanceMontoCot(""); }} />
                    <span>%</span>
                    <span style={{ fontWeight: 600 }}>RD$</span>
                    <input
                      className="hw-input" type="text" inputMode="decimal" style={{ flex: 1, minWidth: 120 }} placeholder="Monto exacto del avance"
                      value={fmtMontoCot(avanceMontoCot !== "" ? avanceMontoCot : (avanceCotMonto ? avanceCotMonto.toFixed(2) : ""))}
                      onChange={(e) => {
                        let v = e.target.value.replace(/[^\d.]/g, "");
                        const i = v.indexOf(".");
                        if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/\./g, "").slice(0, 2);
                        setAvanceMontoCot(v);
                      }}
                    />
                  </div>
                  <div style={{ marginTop: 8, padding: "9px 12px", background: "var(--accent-soft)", borderRadius: 8, fontSize: 13.5, lineHeight: 1.6 }}>
                    <div><b>Avance que debe pagar el cliente:</b> {money(avanceCotMonto)} ({pctCotNum} %)</div>
                    <div><b>Saldo restante:</b> {money(Math.max(totals.total - avanceCotMonto, 0))}</div>
                  </div>
                  <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 4 }}>Escriba el porcentaje, o el monto exacto si el cliente da más o menos.</div>
                </div>
              )}
            </FieldRow>
              </div></div>
              <div className="hw-sec"><div className="hw-sec-title"><Package size={14} /> Productos / servicios</div><div className="hw-sec-body">
              <ItemsEditor items={items} setItems={setItems} productos={productos} setProductos={setProductos} />
              </div></div>
              <div className="hw-total-box" style={{ display: "block" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, opacity: 0.85, marginBottom: 4 }}><span>Subtotal</span><span>{money(totals.sub)}</span></div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, opacity: 0.85, marginBottom: 8 }}><span>{aplicaItbis ? "ITBIS (18%)" : "ITBIS (exento)"}</span><span>{money(totals.itbis)}</span></div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid rgba(255,255,255,0.25)", paddingTop: 8 }}><span className="lbl">Total</span><span className="val">{money(totals.total)}</span></div>
              </div>
            <button className="hw-btn" style={{ width: "100%", justifyContent: "center", padding: "12px 15px", fontSize: 14 }} onClick={guardar}>{editingId ? "Actualizar cotización" : "Generar cotización"}</button>
            </div>
          </div>
        </div>
      )}
      <PrintPreview doc={printDoc} onClose={() => setPrintDoc(null)} negocio={negocio} productos={productos} />
    </div>
  );
}

// ---- Agenda de compromisos con clientes ----
function hoyLocal(d = new Date()) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function sumarDiasAg(iso, n) {
  const [y, m, d] = String(iso).split("-").map(Number);
  return hoyLocal(new Date(y, m - 1, d + n));
}
function mensajeAgenda(c, negocio) {
  const hoy = hoyLocal();
  const cuando = c.fecha === hoy ? "hoy" : c.fecha === sumarDiasAg(hoy, 1) ? "mañana" : "el " + fmtFecha(c.fecha);
  const hh = new Date().getHours();
  const saludo = hh >= 18 ? "Buenas noches" : hh >= 12 ? "Buenas tardes" : "Buen día";
  return `${saludo}, ${c.clienteNombre}. Le recordamos su cita con ${negocio.nombre} ${cuando}${c.hora ? " a las " + fmtHora12(c.hora) : ""}: ${c.titulo}.` +
    (negocio.telefono ? ` Cualquier cambio, escríbanos al ${negocio.telefono}.` : "");
}

function Agenda({ agenda, setAgenda, clientes, negocio }) {
  const [filtro, setFiltro] = useState("hoy");
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const FORM_VACIO = { clienteId: "", clienteNombre: "", telefono: "", titulo: "", detalle: "", fecha: "", hora: "" };
  const [form, setForm] = useState(FORM_VACIO);
  const [intentado, setIntentado] = useState(false);
  const hoy = hoyLocal();
  const manana = sumarDiasAg(hoy, 1);
  const finSemana = sumarDiasAg(hoy, 6);

  const lista = agenda
    .filter((c) => {
      if (filtro === "hoy") return c.fecha === hoy;
      if (filtro === "manana") return c.fecha === manana;
      if (filtro === "semana") return c.fecha >= hoy && c.fecha <= finSemana;
      if (filtro === "pendientes") return c.estado !== "Cumplido";
      if (filtro === "cumplidos") return c.estado === "Cumplido";
      return true;
    })
    .sort((a, b) => String(a.fecha || "").localeCompare(String(b.fecha || "")) || String(a.hora || "99:99").localeCompare(String(b.hora || "99:99")));

  const FILTROS = [["hoy", "Hoy"], ["manana", "Mañana"], ["semana", "Esta semana"], ["pendientes", "Pendientes"], ["cumplidos", "Cumplidos"], ["todos", "Todos"]];

  function abrirNuevo() {
    setEditId(null);
    setForm({ ...FORM_VACIO, fecha: hoy });
    setIntentado(false);
    setOpen(true);
  }
  function abrirEditar(c) {
    setEditId(c.id);
    setForm({ clienteId: c.clienteId || "", clienteNombre: c.clienteNombre || "", telefono: c.telefono || "", titulo: c.titulo || "", detalle: c.detalle || "", fecha: c.fecha || hoy, hora: c.hora || "" });
    setIntentado(false);
    setOpen(true);
  }
  function elegirCliente(id) {
    const cl = clientes.find((x) => x.id === id);
    if (!cl) return;
    setForm((f) => ({ ...f, clienteId: cl.id, clienteNombre: cl.nombre || "", telefono: cl.telefono || "" }));
  }
  function guardar() {
    setIntentado(true);
    if (!form.clienteNombre.trim() || !form.titulo.trim() || !form.fecha) return;
    const datos = {
      clienteId: form.clienteId || null, clienteNombre: form.clienteNombre.trim(), telefono: form.telefono.trim(),
      titulo: form.titulo.trim(), detalle: form.detalle.trim(), fecha: form.fecha, hora: form.hora || "",
    };
    if (editId) setAgenda(agenda.map((c) => (c.id === editId ? { ...c, ...datos } : c)));
    else setAgenda([...agenda, { id: uid(), ...datos, estado: "Pendiente" }]);
    setOpen(false);
  }
  function marcar(c) {
    setAgenda(agenda.map((x) => (x.id === c.id ? { ...x, estado: x.estado === "Cumplido" ? "Pendiente" : "Cumplido" } : x)));
  }
  function eliminar(c) {
    if (window.confirm("¿Eliminar este compromiso?\n\n" + c.titulo + " · " + c.clienteNombre)) setAgenda(agenda.filter((x) => x.id !== c.id));
  }

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Agenda</div><div className="hw-sub">Compromisos con clientes · {agenda.filter((c) => c.estado !== "Cumplido").length} pendientes</div></div>
        <button className="hw-btn" onClick={abrirNuevo}><Plus size={15} /> Nuevo compromiso</button>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        {FILTROS.map(([id, txt]) => (
          <button key={id} className={"hw-btn small " + (filtro === id ? "" : "ghost")} onClick={() => setFiltro(id)}>{txt}</button>
        ))}
      </div>

      <div className="hw-panel">
        <table className="hw-table">
          <thead><tr><th>Fecha y hora</th><th>Compromiso</th><th>Cliente</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {lista.map((c) => {
              const atrasado = c.estado !== "Cumplido" && c.fecha < hoy;
              return (
                <tr key={c.id}>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <b>{c.hora ? fmtHora12(c.hora) : "Sin hora"}</b>
                    <div className="hw-quick-meta">{c.fecha === hoy ? "Hoy" : c.fecha === manana ? "Mañana" : fmtFecha(c.fecha)}</div>
                  </td>
                  <td>{c.titulo}{c.detalle && <div className="hw-quick-meta">{c.detalle}</div>}</td>
                  <td>{c.clienteNombre}<div className="hw-quick-meta">{c.telefono || "Sin teléfono"}</div></td>
                  <td><EstadoBadge estado={c.estado || "Pendiente"} />{atrasado && <span className="hw-badge red" style={{ marginLeft: 6 }}>Atrasado</span>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className="hw-btn soft-green small" onClick={() => enviarWhatsApp(c.telefono, mensajeAgenda(c, negocio))}><MessageCircle size={13} /> WhatsApp</button>{" "}
                    <button className="hw-btn ghost small" onClick={() => marcar(c)}>{c.estado === "Cumplido" ? "Reabrir" : "Cumplido"}</button>{" "}
                    <button className="hw-btn soft-blue small" onClick={() => abrirEditar(c)}>Editar</button>{" "}
                    <button className="hw-btn soft-red small" onClick={() => eliminar(c)}>Eliminar</button>
                  </td>
                </tr>
              );
            })}
            {lista.length === 0 && <tr><td colSpan={5} className="hw-empty">No hay compromisos en esta vista</td></tr>}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="hw-modal-overlay">
          <div className="hw-modal pro" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title"><Clock size={20} /> {editId ? "Editar compromiso" : "Nuevo compromiso"}</div><button className="hw-close" onClick={() => setOpen(false)}><X size={18} /></button></div>
            <div className="hw-pro-body">
              <div className="hw-sec"><div className="hw-sec-title"><Users size={14} /> Cliente</div><div className="hw-sec-body">
                <FieldRow label="Buscar cliente registrado (opcional)"><SelectorCliente clientes={clientes} value={form.clienteId} onChange={elegirCliente} /></FieldRow>
                <FieldRow label="Nombre del cliente *"><input className={"hw-input" + (intentado && !form.clienteNombre.trim() ? " hw-falta" : "")} value={form.clienteNombre} onChange={(e) => setForm({ ...form, clienteNombre: e.target.value })} /></FieldRow>
                <FieldRow label="Teléfono (para WhatsApp)"><input className="hw-input" inputMode="tel" placeholder="809-000-0000" value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} /></FieldRow>
              </div></div>
              <div className="hw-sec"><div className="hw-sec-title"><ClipboardList size={14} /> Compromiso</div><div className="hw-sec-body">
                <FieldRow label="¿Qué se acordó? *"><input className={"hw-input" + (intentado && !form.titulo.trim() ? " hw-falta" : "")} placeholder="Ej. Instalación de cámaras, visita técnica, entrega de cotización..." value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} /></FieldRow>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <FieldRow label="Fecha *"><input className={"hw-input" + (intentado && !form.fecha ? " hw-falta" : "")} type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} /></FieldRow>
                  <FieldRow label="Hora"><HoraAMPM value={form.hora} onChange={(v) => setForm({ ...form, hora: v })} /></FieldRow>
                </div>
                <FieldRow label="Detalle / dirección (opcional)"><textarea className="hw-input" rows={2} value={form.detalle} onChange={(e) => setForm({ ...form, detalle: e.target.value })} /></FieldRow>
              </div></div>
              <button className="hw-btn" style={{ width: "100%", justifyContent: "center", padding: "12px 15px", fontSize: 14 }} onClick={guardar}>{editId ? "Guardar cambios" : "Guardar compromiso"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const ESTADOS_RECEPCION = ["Recibido", "En diagnóstico", "En reparación", "Esperando repuesto", "Listo", "Entregado"];

function nextRec(recepciones) {
  const nums = recepciones.map((r) => parseInt(r.numero.replace("REC-", ""), 10)).filter((n) => !isNaN(n));
  const max = nums.length ? Math.max(...nums) : 30;
  return "REC-" + String(max + 1).padStart(4, "0");
}

function RecepcionEquipos({ recepciones, setRecepciones, clientes }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ clienteId: "", tipo: "", marcaModelo: "", serie: "", accesorios: "", falla: "", tecnico: "" });

  function crear() {
    const cliente = clientes.find((c) => c.id === form.clienteId);
    if (!cliente || !form.tipo.trim()) return;
    setRecepciones([...recepciones, {
      id: uid(), numero: nextRec(recepciones), clienteNombre: cliente.nombre, tipo: form.tipo, marcaModelo: form.marcaModelo,
      serie: form.serie, accesorios: form.accesorios, falla: form.falla, tecnico: form.tecnico, estado: "Recibido",
      fecha: new Date().toISOString().slice(0, 10),
    }]);
    setForm({ clienteId: "", tipo: "", marcaModelo: "", serie: "", accesorios: "", falla: "", tecnico: "" });
    setOpen(false);
  }

  function cambiarEstado(id, estado) {
    setRecepciones(recepciones.map((r) => (r.id === id ? { ...r, estado } : r)));
    if (selected?.id === id) setSelected({ ...selected, estado });
  }

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Recepción de equipos</div><div className="hw-sub">{recepciones.length} equipos registrados para diagnóstico o reparación</div></div>
        <button className="hw-btn" onClick={() => setOpen(true)}><Plus size={15} /> Recibir equipo</button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: selected ? "1.3fr 1fr" : "1fr", gap: 16 }}>
        <div className="hw-panel">
          <table className="hw-table hw-t-recepcion">
            <thead><tr><th>No.</th><th>Cliente</th><th>Equipo</th><th>Técnico</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {recepciones.slice().reverse().map((r) => (
                <tr key={r.id} style={{ cursor: "pointer" }} onClick={() => setSelected(r)}>
                  <td className="hw-mono">{r.numero}</td>
                  <td>{r.clienteNombre}</td>
                  <td>{r.tipo}<div className="hw-quick-meta">{r.marcaModelo}</div></td>
                  <td>{r.tecnico || "—"}</td>
                  <td><EstadoBadge estado={r.estado} /></td>
                  <td><button className="hw-btn soft-purple small" onClick={(e) => { e.stopPropagation(); setSelected(r); }}>Ver</button></td>
                </tr>
              ))}
              {recepciones.length === 0 && <tr><td colSpan={6} className="hw-empty">No hay equipos registrados</td></tr>}
            </tbody>
          </table>
        </div>

        {selected && (
          <div className="hw-panel">
            <div className="hw-panel-head">
              <div className="hw-panel-title">{selected.numero} · {selected.tipo}</div>
              <button className="hw-close" onClick={() => setSelected(null)}><X size={16} /></button>
            </div>
            <div style={{ padding: 18, fontSize: 13 }}>
              <p><b>Cliente:</b> {selected.clienteNombre}</p>
              <p><b>Marca/Modelo:</b> {selected.marcaModelo || "—"}</p>
              <p><b>Serie:</b> {selected.serie || "—"}</p>
              <p><b>Accesorios:</b> {selected.accesorios || "—"}</p>
              <p><b>Técnico asignado:</b> {selected.tecnico || "—"}</p>
              <p><b>Fecha recepción:</b> {fmtFecha(selected.fecha)}</p>
              {selected.falla && <p style={{ background: "var(--purple-soft)", padding: "8px 10px", borderRadius: 8, marginTop: 10 }}><b>Falla reportada:</b> {selected.falla}</p>}
              <div style={{ marginTop: 16 }}>
                <div className="hw-panel-title" style={{ marginBottom: 8 }}>Cambiar estado</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {ESTADOS_RECEPCION.map((e) => (
                    <button key={e} className={"hw-btn small " + (e === selected.estado ? "" : "ghost")} onClick={() => cambiarEstado(selected.id, e)}>{e}</button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {open && (
        <div className="hw-modal-overlay">
          <div className="hw-modal pro" onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title">Recibir equipo · {nextRec(recepciones)}</div><button className="hw-close" onClick={() => setOpen(false)}><X size={18} /></button></div>
            <div className="hw-pro-body">
              <div className="hw-sec"><div className="hw-sec-title"><Wrench size={14} /> Cliente y equipo</div><div className="hw-sec-body">
            <FieldRow label="Cliente *">
              <select className="hw-select" value={form.clienteId} onChange={(e) => setForm({ ...form, clienteId: e.target.value })}>
                <option value="">Seleccionar cliente...</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.negocio ? " · " + c.negocio : ""}</option>)}
              </select>
            </FieldRow>
            <FieldRow label="Tipo de equipo *"><input className="hw-input" placeholder="Ej. Laptop, DVR, cámara IP..." value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} /></FieldRow>
            <FieldRow label="Marca / Modelo"><input className="hw-input" value={form.marcaModelo} onChange={(e) => setForm({ ...form, marcaModelo: e.target.value })} /></FieldRow>
            <FieldRow label="No. de serie"><input className="hw-input" value={form.serie} onChange={(e) => setForm({ ...form, serie: e.target.value })} /></FieldRow>
            <FieldRow label="Accesorios entregados"><input className="hw-input" value={form.accesorios} onChange={(e) => setForm({ ...form, accesorios: e.target.value })} /></FieldRow>
              </div></div>
              <div className="hw-sec"><div className="hw-sec-title"><ClipboardList size={14} /> Falla y técnico</div><div className="hw-sec-body">
            <FieldRow label="Falla reportada"><textarea className="hw-input" rows={2} value={form.falla} onChange={(e) => setForm({ ...form, falla: e.target.value })} /></FieldRow>
            <FieldRow label="Técnico asignado"><input className="hw-input" value={form.tecnico} onChange={(e) => setForm({ ...form, tecnico: e.target.value })} /></FieldRow>
              </div></div>
            <button className="hw-btn" style={{ width: "100%", justifyContent: "center", padding: "12px 15px", fontSize: 14 }} onClick={crear}>Registrar recepción</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function nextOt(ordenes) {
  const nums = ordenes.map((o) => parseInt(o.numero.replace("OT-", ""), 10)).filter((n) => !isNaN(n));
  const max = nums.length ? Math.max(...nums) : 70;
  return "OT-" + String(max + 1).padStart(4, "0");
}

function OrdenesTrabajo({ ordenes, setOrdenes, clientes }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ clienteId: "", tipo: "", direccion: "", descripcion: "", tecnico: "" });

  function crear() {
    const cliente = clientes.find((c) => c.id === form.clienteId);
    if (!cliente || !form.tipo) return;
    setOrdenes([...ordenes, {
      id: uid(), numero: nextOt(ordenes), clienteNombre: cliente.nombre, tipo: form.tipo, direccion: form.direccion,
      descripcion: form.descripcion, tecnico: form.tecnico, estado: "Agendada", fecha: new Date().toISOString().slice(0, 10),
    }]);
    setForm({ clienteId: "", tipo: "", direccion: "", descripcion: "", tecnico: "" });
    setOpen(false);
  }

  function cambiarEstado(id, estado) {
    setOrdenes(ordenes.map((o) => (o.id === id ? { ...o, estado } : o)));
    if (selected?.id === id) setSelected({ ...selected, estado });
  }

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Órdenes de trabajo</div><div className="hw-sub">{ordenes.length} órdenes de instalación, desarrollo o soporte</div></div>
        <button className="hw-btn" onClick={() => setOpen(true)}><Plus size={15} /> Nueva orden</button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: selected ? "1.3fr 1fr" : "1fr", gap: 16 }}>
        <div className="hw-panel">
          <table className="hw-table hw-t-ordenes">
            <thead><tr><th>No.</th><th>Cliente</th><th>Tipo de trabajo</th><th>Técnico</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {ordenes.slice().reverse().map((o) => (
                <tr key={o.id} style={{ cursor: "pointer" }} onClick={() => setSelected(o)}>
                  <td className="hw-mono">{o.numero}</td>
                  <td>{o.clienteNombre}</td>
                  <td>{o.tipo}</td>
                  <td>{o.tecnico || "—"}</td>
                  <td><EstadoBadge estado={o.estado} /></td>
                  <td><button className="hw-btn soft-jade small" onClick={(e) => { e.stopPropagation(); setSelected(o); }}>Ver</button></td>
                </tr>
              ))}
              {ordenes.length === 0 && <tr><td colSpan={6} className="hw-empty">No hay órdenes de trabajo registradas</td></tr>}
            </tbody>
          </table>
        </div>

        {selected && (
          <div className="hw-panel">
            <div className="hw-panel-head">
              <div className="hw-panel-title">{selected.numero} · {selected.tipo}</div>
              <button className="hw-close" onClick={() => setSelected(null)}><X size={16} /></button>
            </div>
            <div style={{ padding: 18, fontSize: 13 }}>
              <p><b>Cliente:</b> {selected.clienteNombre}</p>
              {selected.direccion && <p style={{ display: "flex", alignItems: "flex-start", gap: 6 }}><MapPin size={14} style={{ marginTop: 2, flexShrink: 0 }} /> {selected.direccion}</p>}
              <p><b>Técnico asignado:</b> {selected.tecnico || "—"}</p>
              <p><b>Fecha programada:</b> {fmtFecha(selected.fecha)}</p>
              {selected.descripcion && <p style={{ background: "var(--jade-soft)", padding: "8px 10px", borderRadius: 8, marginTop: 10 }}><b>Descripción del trabajo:</b> {selected.descripcion}</p>}
              <div style={{ marginTop: 16 }}>
                <div className="hw-panel-title" style={{ marginBottom: 8 }}>Cambiar estado</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {ESTADOS_ORDEN.map((e) => (
                    <button key={e} className={"hw-btn small " + (e === selected.estado ? "" : "ghost")} onClick={() => cambiarEstado(selected.id, e)}>{e}</button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {open && (
        <div className="hw-modal-overlay">
          <div className="hw-modal pro" onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title">Nueva orden · {nextOt(ordenes)}</div><button className="hw-close" onClick={() => setOpen(false)}><X size={18} /></button></div>
            <div className="hw-pro-body">
              <div className="hw-sec"><div className="hw-sec-title"><Hammer size={14} /> Cliente y trabajo</div><div className="hw-sec-body">
            <FieldRow label="Cliente *">
              <select className="hw-select" value={form.clienteId} onChange={(e) => setForm({ ...form, clienteId: e.target.value })}>
                <option value="">Seleccionar cliente...</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.negocio ? " · " + c.negocio : ""}</option>)}
              </select>
            </FieldRow>
            <FieldRow label="Tipo de trabajo *">
              <select className="hw-select" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                <option value="">Seleccionar...</option>
                {TIPOS_TRABAJO.map((t) => <option key={t}>{t}</option>)}
              </select>
            </FieldRow>
            <FieldRow label="Dirección del trabajo"><input className="hw-input" value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} /></FieldRow>
              </div></div>
              <div className="hw-sec"><div className="hw-sec-title"><ClipboardList size={14} /> Detalle y técnico</div><div className="hw-sec-body">
            <FieldRow label="Descripción"><textarea className="hw-input" rows={2} value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} /></FieldRow>
            <FieldRow label="Técnico asignado"><input className="hw-input" value={form.tecnico} onChange={(e) => setForm({ ...form, tecnico: e.target.value })} /></FieldRow>
              </div></div>
            <button className="hw-btn" style={{ width: "100%", justifyContent: "center", padding: "12px 15px", fontSize: 14 }} onClick={crear}>Crear orden de trabajo</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Caja({ sesiones, setSesiones, movimientos, setMovimientos, facturas, miEmail }) {
  const hoy = new Date().toISOString().slice(0, 10);
  const sesionAbierta = sesiones.find((s) => s.estado === "Abierta");
  const [montoApertura, setMontoApertura] = useState("");
  const [cerrando, setCerrando] = useState(false);
  const [montoContado, setMontoContado] = useState("");
  const [movTipo, setMovTipo] = useState("Entrada");
  const [movMonto, setMovMonto] = useState("");
  const [movDesc, setMovDesc] = useState("");

  const movSesion = sesionAbierta ? movimientos.filter((m) => m.sesionId === sesionAbierta.id) : [];
  const ventasEfectivo = sesionAbierta
    ? facturas.filter((f) => f.fecha === sesionAbierta.fecha && f.metodo === "Efectivo" && f.estado !== "Anulada").reduce((s, f) => s + calcTotal(f.items, f.aplicaItbis).total, 0)
    : 0;
  const entradas = movSesion.filter((m) => m.tipo === "Entrada").reduce((s, m) => s + Number(m.monto), 0);
  const salidas = movSesion.filter((m) => m.tipo !== "Entrada").reduce((s, m) => s + Number(m.monto), 0);
  const esperado = sesionAbierta ? Number(sesionAbierta.montoApertura || 0) + ventasEfectivo + entradas - salidas : 0;

  function abrirCaja() {
    setSesiones([...sesiones, { id: uid(), fecha: hoy, montoApertura: Number(montoApertura) || 0, estado: "Abierta", usuarioEmail: miEmail }]);
    setMontoApertura("");
  }
  function agregarMovimiento() {
    if (!sesionAbierta || !movMonto) return;
    setMovimientos([...movimientos, { id: uid(), sesionId: sesionAbierta.id, tipo: movTipo, monto: Number(movMonto) || 0, descripcion: movDesc, fechaHora: new Date().toISOString() }]);
    setMovMonto("");
    setMovDesc("");
  }
  function cerrarCaja() {
    const contado = Number(montoContado) || 0;
    setSesiones(sesiones.map((s) => (s.id === sesionAbierta.id ? { ...s, estado: "Cerrada", montoCierre: contado, montoEsperado: esperado, diferencia: contado - esperado } : s)));
    setCerrando(false);
    setMontoContado("");
  }

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Caja</div><div className="hw-sub">{sesionAbierta ? "Caja abierta desde " + fmtFecha(sesionAbierta.fecha) : "No hay caja abierta"}</div></div>
        {!sesionAbierta && <button className="hw-btn" onClick={abrirCaja}><Plus size={15} /> Abrir caja</button>}
      </div>

      {sesionAbierta ? (
        <>
          <div className="hw-grid" style={{ marginBottom: 16 }}>
            <div className="hw-card">
              <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--green-soft)" }}><Banknote size={17} color="var(--green)" /></div></div>
              <div className="hw-kpi-label">Monto de apertura</div>
              <div className="hw-kpi-value">{money(sesionAbierta.montoApertura)}</div>
            </div>
            <div className="hw-card">
              <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--blue-soft)" }}><Wallet size={17} color="var(--blue)" /></div></div>
              <div className="hw-kpi-label">Ventas en efectivo hoy</div>
              <div className="hw-kpi-value">{money(ventasEfectivo)}</div>
            </div>
            <div className="hw-card">
              <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--accent-soft)" }}><Coins size={17} color="var(--accent2)" /></div></div>
              <div className="hw-kpi-label">Entradas − salidas manuales</div>
              <div className="hw-kpi-value">{money(entradas - salidas)}</div>
            </div>
            <div className="hw-card">
              <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--red-soft)" }}><ShieldAlert size={17} color="var(--red)" /></div></div>
              <div className="hw-kpi-label">Efectivo esperado</div>
              <div className="hw-kpi-value">{money(esperado)}</div>
            </div>
          </div>

          <div className="hw-panel" style={{ padding: 16, marginBottom: 16 }}>
            <div style={{ fontWeight: 600, marginBottom: 10 }}>Registrar movimiento</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <select className="hw-select" value={movTipo} onChange={(e) => setMovTipo(e.target.value)} style={{ maxWidth: 140 }}>
                <option>Entrada</option><option>Salida</option><option>Gasto</option>
              </select>
              <input className="hw-input" type="number" placeholder="Monto" value={movMonto} onChange={(e) => setMovMonto(e.target.value)} style={{ maxWidth: 130 }} />
              <input className="hw-input" placeholder="Descripción" value={movDesc} onChange={(e) => setMovDesc(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
              <button className="hw-btn" onClick={agregarMovimiento}><Plus size={14} /> Agregar</button>
            </div>
          </div>

          <div className="hw-panel" style={{ marginBottom: 16 }}>
            <table className="hw-table hw-t-cajamov">
              <thead><tr><th>Hora</th><th>Tipo</th><th>Monto</th><th>Descripción</th></tr></thead>
              <tbody>
                {movSesion.slice().reverse().map((m) => (
                  <tr key={m.id}>
                    <td>{new Date(m.fechaHora).toLocaleTimeString("es-DO", { hour: "2-digit", minute: "2-digit" })}</td>
                    <td>{m.tipo}</td>
                    <td>{money(m.monto)}</td>
                    <td>{m.descripcion}</td>
                  </tr>
                ))}
                {movSesion.length === 0 && <tr><td colSpan={4} className="hw-empty">Sin movimientos todavía</td></tr>}
              </tbody>
            </table>
          </div>

          <button className="hw-btn soft-red" onClick={() => setCerrando(true)}>Cerrar caja</button>
        </>
      ) : (
        <div className="hw-panel" style={{ padding: 16 }}>
          <FieldRow label="Monto de apertura (efectivo inicial)">
            <input className="hw-input" type="number" autoFocus value={montoApertura} onChange={(e) => setMontoApertura(e.target.value)} />
          </FieldRow>
        </div>
      )}

      <div className="hw-panel" style={{ marginTop: 20 }}>
        <div style={{ padding: "14px 16px", fontWeight: 600 }}>Historial de cajas</div>
        <table className="hw-table hw-t-cajahist">
          <thead><tr><th>Fecha</th><th>Apertura</th><th>Cierre</th><th>Esperado</th><th>Diferencia</th><th>Estado</th></tr></thead>
          <tbody>
            {sesiones.slice().reverse().map((s) => (
              <tr key={s.id}>
                <td>{fmtFecha(s.fecha)}</td>
                <td>{money(s.montoApertura)}</td>
                <td>{s.montoCierre != null ? money(s.montoCierre) : "—"}</td>
                <td>{s.montoEsperado != null ? money(s.montoEsperado) : "—"}</td>
                <td style={{ color: s.diferencia < 0 ? "var(--red)" : s.diferencia > 0 ? "var(--green)" : undefined, fontWeight: 600 }}>{s.diferencia != null ? money(s.diferencia) : "—"}</td>
                <td><EstadoBadge estado={s.estado} /></td>
              </tr>
            ))}
            {sesiones.length === 0 && <tr><td colSpan={6} className="hw-empty">Sin cajas registradas todavía</td></tr>}
          </tbody>
        </table>
      </div>

      {cerrando && (
        <div className="hw-modal-overlay">
          <div className="hw-modal" style={{ maxWidth: 360 }} onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title">Cerrar caja</div><button className="hw-close" onClick={() => setCerrando(false)}><X size={18} /></button></div>
            <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 10 }}>Efectivo esperado: <b>{money(esperado)}</b></div>
            <FieldRow label="Efectivo contado real">
              <input className="hw-input" type="number" autoFocus value={montoContado} onChange={(e) => setMontoContado(e.target.value)} />
            </FieldRow>
            <button className="hw-btn" style={{ width: "100%", justifyContent: "center", marginTop: 10 }} onClick={cerrarCaja}>Confirmar cierre</button>
          </div>
        </div>
      )}
    </div>
  );
}

const TIPOS_MOV_BANCO_ENTRADA = ["Depósito", "Transferencia recibida", "Pago de factura (transferencia)", "Abono de factura (transferencia)"];

function esCuentaCredito(cuenta) {
  return cuenta?.tipo === "Crédito";
}

// Para cuentas normales (Corriente/Ahorros) el "saldo" es el dinero disponible:
// sube con depósitos y baja con retiros. Para una tarjeta de Crédito es al revés:
// lo que devuelve esta función es la DEUDA (lo que se debe), que sube con los
// "Cargo" y baja con los "Pago".
function saldoDeCuenta(cuenta, movimientos) {
  const movs = movimientos.filter((m) => m.cuentaId === cuenta.id);
  if (esCuentaCredito(cuenta)) {
    const cargos = movs.filter((m) => m.tipo === "Cargo").reduce((s, m) => s + Number(m.monto), 0);
    const pagos = movs.filter((m) => m.tipo === "Pago").reduce((s, m) => s + Number(m.monto), 0);
    return Number(cuenta.saldoInicial || 0) + cargos - pagos;
  }
  const entradas = movs.filter((m) => TIPOS_MOV_BANCO_ENTRADA.includes(m.tipo)).reduce((s, m) => s + Number(m.monto), 0);
  const salidas = movs.filter((m) => !TIPOS_MOV_BANCO_ENTRADA.includes(m.tipo)).reduce((s, m) => s + Number(m.monto), 0);
  return Number(cuenta.saldoInicial || 0) + entradas - salidas;
}

function Bancos({ cuentas, setCuentas, movimientos, setMovimientos }) {
  const [openCuenta, setOpenCuenta] = useState(false);
  const [form, setForm] = useState({ nombre: "", tipo: "Corriente", banco: "Banreservas", ultimos4: "", saldoInicial: 0, limiteCredito: 0, esPredeterminada: false, plantillaId: "" });
  const [cuentaSel, setCuentaSel] = useState(null);
  const [movTipo, setMovTipo] = useState("Depósito");
  const [movMonto, setMovMonto] = useState("");
  const [movDesc, setMovDesc] = useState("");
  const [movDestinoId, setMovDestinoId] = useState("");

  const activa = cuentas.find((c) => c.id === cuentaSel) || cuentas[0] || null;

  useEffect(() => {
    setMovTipo(esCuentaCredito(activa) ? "Cargo" : "Depósito");
  }, [activa?.id]);

  function abrirNuevaCuenta() {
    setForm({ nombre: "", tipo: "Corriente", banco: "Banreservas", ultimos4: "", saldoInicial: 0, limiteCredito: 0, esPredeterminada: cuentas.length === 0, plantillaId: "" });
    setOpenCuenta(true);
  }

  function elegirPlantilla(t) {
    setForm({ ...form, plantillaId: t.id, banco: t.banco, tipo: t.tipo, ultimos4: t.ultimos4, nombre: form.nombre || t.etiqueta });
  }

  function guardarCuenta() {
    if (!form.nombre.trim()) { alert("Ponle un nombre o apodo a la cuenta (ej. Corriente principal)."); return; }
    const nueva = { id: uid(), nombre: form.nombre.trim(), tipo: form.tipo, banco: form.banco.trim() || "Banreservas", ultimos4: form.ultimos4.trim(), plantillaId: form.plantillaId || "", saldoInicial: Number(form.saldoInicial) || 0, limiteCredito: form.tipo === "Crédito" ? Number(form.limiteCredito) || 0 : 0, esPredeterminada: form.tipo === "Crédito" ? false : !!form.esPredeterminada, creadoEn: new Date().toISOString() };
    let listaFinal = [...cuentas, nueva];
    if (nueva.esPredeterminada) {
      listaFinal = listaFinal.map((c) => (c.id === nueva.id ? c : { ...c, esPredeterminada: false }));
    }
    setCuentas(listaFinal);
    setCuentaSel(nueva.id);
    setOpenCuenta(false);
  }

  function marcarPredeterminada(id) {
    setCuentas(cuentas.map((c) => ({ ...c, esPredeterminada: c.id === id })));
  }

  function eliminarCuenta(id) {
    if (!confirm("¿Eliminar esta cuenta? Se perderá su historial de movimientos.")) return;
    setCuentas(cuentas.filter((c) => c.id !== id));
    setMovimientos(movimientos.filter((m) => m.cuentaId !== id));
    if (cuentaSel === id) setCuentaSel(null);
  }

  function registrarMovimiento() {
    if (!activa || !movMonto || Number(movMonto) <= 0) return;
    const monto = Number(movMonto);
    const ahora = new Date().toISOString();
    if (movTipo === "Transferencia a otra cuenta") {
      if (!movDestinoId || movDestinoId === activa.id) { alert("Selecciona la cuenta destino."); return; }
      setMovimientos([
        ...movimientos,
        { id: uid(), cuentaId: activa.id, tipo: "Transferencia enviada", monto, descripcion: movDesc || `Transferencia a ${cuentas.find((c) => c.id === movDestinoId)?.nombre || ""}`, fechaHora: ahora, cuentaDestinoId: movDestinoId },
        { id: uid(), cuentaId: movDestinoId, tipo: "Transferencia recibida", monto, descripcion: movDesc || `Transferencia desde ${activa.nombre}`, fechaHora: ahora, cuentaDestinoId: activa.id },
      ]);
    } else {
      setMovimientos([...movimientos, { id: uid(), cuentaId: activa.id, tipo: movTipo, monto, descripcion: movDesc, fechaHora: ahora }]);
    }
    setMovMonto("");
    setMovDesc("");
    setMovDestinoId("");
  }

  const movActiva = activa ? movimientos.filter((m) => m.cuentaId === activa.id).slice().reverse() : [];
  const cuentasDebito = cuentas.filter((c) => !esCuentaCredito(c));
  const cuentasCredito = cuentas.filter((c) => esCuentaCredito(c));
  const totalBancos = cuentasDebito.reduce((s, c) => s + saldoDeCuenta(c, movimientos), 0);
  const totalDeudaCredito = cuentasCredito.reduce((s, c) => s + saldoDeCuenta(c, movimientos), 0);

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Bancos</div><div className="hw-sub">Cuentas bancarias, tarjetas de crédito, depósitos, retiros y transferencias</div></div>
        <button className="hw-btn" onClick={abrirNuevaCuenta}><Plus size={15} /> Nueva cuenta</button>
      </div>

      <div className="hw-grid" style={{ marginBottom: 16 }}>
        <div className="hw-card">
          <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--blue-soft)" }}><Landmark size={17} color="var(--blue)" /></div></div>
          <div className="hw-kpi-label">Total disponible (cuentas de débito)</div>
          <div className="hw-kpi-value" style={{ color: "var(--blue)" }}>{money(totalBancos)}</div>
        </div>
        {cuentasCredito.length > 0 && (
          <div className="hw-card">
            <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--red-soft)" }}><CreditCard size={17} color="var(--red)" /></div></div>
            <div className="hw-kpi-label">Total adeudado en tarjetas de crédito</div>
            <div className="hw-kpi-value" style={{ color: "var(--red)" }}>{money(totalDeudaCredito)}</div>
          </div>
        )}
      </div>

      {cuentas.length === 0 ? (
        <div className="hw-panel" style={{ padding: 30, textAlign: "center", color: "var(--muted)" }}>
          Todavía no ha agregado ninguna cuenta bancaria. Haga clic en "Nueva cuenta" para empezar.
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
            {cuentas.map((c) => {
              const plantilla = TARJETAS_BANCO.find((t) => t.id === c.plantillaId);
              return (
                <div key={c.id} onClick={() => setCuentaSel(c.id)}
                  className="hw-card" style={{ cursor: "pointer", minWidth: 240, flex: "1 1 240px", borderColor: activa?.id === c.id ? "var(--blue)" : undefined, boxShadow: activa?.id === c.id ? "0 0 0 2px var(--blue-soft)" : undefined }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                    <div style={{ display: "flex", gap: 10, alignItems: "flex-start", minWidth: 0 }}>
                      {plantilla && (
                        <div style={{ width: 50, height: 32, flexShrink: 0, borderRadius: 5, overflow: "hidden", boxShadow: "0 1px 3px rgba(16,24,39,0.25)" }}>
                          <div style={{ width: "100%", height: "100%", backgroundImage: `url(${plantilla.imagen})`, backgroundSize: "cover", backgroundPosition: "center" }} />
                        </div>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 14.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.nombre}</div>
                        <div style={{ fontSize: 11.5, color: "var(--muted)" }}>{c.banco} · {c.tipo}{c.ultimos4 ? ` · ····${c.ultimos4}` : ""}</div>
                      </div>
                    </div>
                    {c.esPredeterminada && <span className="hw-badge blue" style={{ flexShrink: 0 }}>Predeterminada</span>}
                  </div>
                  {esCuentaCredito(c) ? (
                    <div style={{ marginTop: 12, display: "flex", gap: 18 }}>
                      <div>
                        <div style={{ fontSize: 11, color: "var(--muted)" }}>Debe</div>
                        <div className="hw-kpi-value" style={{ fontSize: 19, color: "var(--red)" }}>{money(saldoDeCuenta(c, movimientos))}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: "var(--muted)" }}>Disponible</div>
                        <div className="hw-kpi-value" style={{ fontSize: 19 }}>{money(Number(c.limiteCredito || 0) - saldoDeCuenta(c, movimientos))}</div>
                      </div>
                    </div>
                  ) : (
                    <div className="hw-kpi-value" style={{ marginTop: 12, fontSize: 21 }}>{money(saldoDeCuenta(c, movimientos))}</div>
                  )}
                  <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
                    {!c.esPredeterminada && !esCuentaCredito(c) && <button className="hw-btn ghost small" onClick={(e) => { e.stopPropagation(); marcarPredeterminada(c.id); }}>Hacer predeterminada</button>}
                    <button className="hw-btn soft-red small" onClick={(e) => { e.stopPropagation(); eliminarCuenta(c.id); }}>Eliminar</button>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: -8, marginBottom: 16 }}>
            La cuenta marcada como "Predeterminada" es donde se suma automáticamente el dinero de las facturas pagadas por transferencia.
          </div>

          {activa && (
            <>
              <div className="hw-panel" style={{ padding: 16, marginBottom: 16 }}>
                <div style={{ fontWeight: 600, marginBottom: 10 }}>Registrar movimiento en "{activa.nombre}"</div>
                {esCuentaCredito(activa) && (
                  <div style={{ fontSize: 11.5, color: "var(--muted)", marginBottom: 10 }}>
                    Un "Cargo" es cuando usa la tarjeta (sube lo que debe). Un "Pago" es cuando le abona al banco (baja lo que debe).
                  </div>
                )}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <select className="hw-select" value={movTipo} onChange={(e) => setMovTipo(e.target.value)} style={{ maxWidth: 220 }}>
                    {esCuentaCredito(activa) ? (
                      <>
                        <option>Cargo</option>
                        <option>Pago</option>
                      </>
                    ) : (
                      <>
                        <option>Depósito</option>
                        <option>Retiro</option>
                        <option>Transferencia a otra cuenta</option>
                      </>
                    )}
                  </select>
                  {movTipo === "Transferencia a otra cuenta" && (
                    <select className="hw-select" value={movDestinoId} onChange={(e) => setMovDestinoId(e.target.value)} style={{ maxWidth: 200 }}>
                      <option value="">Cuenta destino...</option>
                      {cuentas.filter((c) => c.id !== activa.id).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                    </select>
                  )}
                  <input className="hw-input" type="number" placeholder="Monto" value={movMonto} onChange={(e) => setMovMonto(e.target.value)} style={{ maxWidth: 130 }} />
                  <input className="hw-input" placeholder="Descripción (opcional)" value={movDesc} onChange={(e) => setMovDesc(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
                  <button className="hw-btn" onClick={registrarMovimiento}><Plus size={14} /> Agregar</button>
                </div>
              </div>

              <div className="hw-panel">
                <div style={{ padding: "14px 16px", fontWeight: 600 }}>Movimientos de "{activa.nombre}"</div>
                <table className="hw-table hw-t-bancomov">
                  <thead><tr><th>Fecha</th><th>Tipo</th><th>Monto</th><th>Descripción</th></tr></thead>
                  <tbody>
                    {movActiva.map((m) => {
                      // Para una tarjeta de crédito, "Cargo" sube la deuda (se muestra en rojo) y
                      // "Pago" la baja (se muestra en verde) — es lo opuesto a una cuenta normal.
                      const esSubeDeuda = esCuentaCredito(activa) ? m.tipo === "Cargo" : TIPOS_MOV_BANCO_ENTRADA.includes(m.tipo);
                      const colorMonto = esCuentaCredito(activa) ? (esSubeDeuda ? "var(--red)" : "var(--green)") : (esSubeDeuda ? "var(--green)" : "var(--red)");
                      return (
                        <tr key={m.id}>
                          <td>{new Date(m.fechaHora).toLocaleString("es-DO", { dateStyle: "short", timeStyle: "short" })}</td>
                          <td>{m.tipo}{m.facturaId ? " (automático)" : ""}</td>
                          <td style={{ color: colorMonto, fontWeight: 600 }}>
                            {esSubeDeuda ? "+" : "−"}{money(m.monto)}
                          </td>
                          <td>{m.descripcion}</td>
                        </tr>
                      );
                    })}
                    {movActiva.length === 0 && <tr><td colSpan={4} className="hw-empty">Sin movimientos todavía en esta cuenta</td></tr>}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}

      {openCuenta && (
        <div className="hw-modal-overlay">
          <div className="hw-modal pro" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title">Nueva cuenta bancaria</div><button className="hw-close" onClick={() => setOpenCuenta(false)}><X size={18} /></button></div>
            <div className="hw-pro-body">
              <div className="hw-sec"><div className="hw-sec-title"><CreditCard size={14} /> Tarjeta</div><div className="hw-sec-body">
            <div style={{ fontSize: 12.5, color: "var(--muted)", marginBottom: 8 }}>Elige la tarjeta que corresponde (esto llena el banco y el tipo por ti):</div>
            <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 6, marginBottom: 14 }}>
              {TARJETAS_BANCO.map((t) => (
                <div key={t.id} onClick={() => elegirPlantilla(t)}
                  style={{ flex: "0 0 auto", width: 100, cursor: "pointer" }}>
                  <div style={{ width: 100, height: 63, borderRadius: 7, overflow: "hidden", border: form.plantillaId === t.id ? "2px solid var(--blue)" : "2px solid transparent", boxShadow: form.plantillaId === t.id ? "0 0 0 2px var(--blue-soft)" : "0 1px 3px rgba(16,24,39,0.15)" }}>
                    <div style={{ width: "100%", height: "100%", backgroundImage: `url(${t.imagen})`, backgroundSize: "cover", backgroundPosition: "center" }} />
                  </div>
                  <div style={{ fontSize: 10, padding: "4px 2px 0", color: "var(--muted)", lineHeight: 1.3, textAlign: "center" }}>{t.etiqueta}{t.ultimos4 ? ` ····${t.ultimos4}` : ""}</div>
                </div>
              ))}
              <div key="otra" onClick={() => setForm({ ...form, plantillaId: "" })} style={{ flex: "0 0 auto", width: 100 }}>
                <div style={{ width: 100, height: 63, cursor: "pointer", borderRadius: 7, border: form.plantillaId === "" ? "2px solid var(--blue)" : "1px dashed var(--line)", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", fontSize: 11, color: "var(--muted)", padding: 6 }}>
                  Otra tarjeta / banco
                </div>
              </div>
            </div>

              </div></div>
              <div className="hw-sec"><div className="hw-sec-title"><Landmark size={14} /> Datos de la cuenta</div><div className="hw-sec-body">
            <FieldRow label="Nombre o apodo (ej. Corriente principal)">
              <input className="hw-input" autoFocus value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
            </FieldRow>
            <FieldRow label="Tipo de cuenta">
              <select className="hw-select" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                <option>Corriente</option>
                <option>Ahorros</option>
                <option>Crédito</option>
              </select>
            </FieldRow>
            <FieldRow label="Banco">
              <input className="hw-input" value={form.banco} onChange={(e) => setForm({ ...form, banco: e.target.value })} />
            </FieldRow>
            <FieldRow label="Últimos 4 dígitos de la tarjeta (opcional)">
              <input className="hw-input" maxLength={4} value={form.ultimos4} onChange={(e) => setForm({ ...form, ultimos4: e.target.value.replace(/\D/g, "") })} />
            </FieldRow>
            {form.tipo === "Crédito" ? (
              <>
                <FieldRow label="Límite de crédito">
                  <input className="hw-input" type="number" value={form.limiteCredito} onChange={(e) => setForm({ ...form, limiteCredito: e.target.value })} />
                </FieldRow>
                <FieldRow label="Lo que debe actualmente (con lo que empieza en el sistema)">
                  <input className="hw-input" type="number" value={form.saldoInicial} onChange={(e) => setForm({ ...form, saldoInicial: e.target.value })} />
                </FieldRow>
                <div style={{ fontSize: 11.5, color: "var(--muted)", marginBottom: 14 }}>
                  Revise su último estado de cuenta de la tarjeta y ponga ahí lo que debe hoy — no lo que ha gastado en total, sino el balance pendiente de pagar.
                </div>
              </>
            ) : (
              <>
                <FieldRow label="Saldo actual (con el que empieza en el sistema)">
                  <input className="hw-input" type="number" value={form.saldoInicial} onChange={(e) => setForm({ ...form, saldoInicial: e.target.value })} />
                </FieldRow>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--muted)", marginBottom: 14, cursor: "pointer" }}>
                  <input type="checkbox" checked={form.esPredeterminada} onChange={(e) => setForm({ ...form, esPredeterminada: e.target.checked })} />
                  Usar esta cuenta para recibir automáticamente los pagos por transferencia
                </label>
              </>
            )}
              </div></div>
            <button className="hw-btn" style={{ width: "100%", justifyContent: "center", padding: "12px 15px", fontSize: 14 }} onClick={guardarCuenta}>Guardar cuenta</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Inventario({ productos, setProductos }) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [busqueda, setBusqueda] = useState("");
  const [form, setForm] = useState({ nombre: "", codigo: "", categoria: "", costo: 0, precio: 0, stock: 0, minimo: 2, caracteristicas: "" });
  const [etiquetaProducto, setEtiquetaProducto] = useState(null);
  const [intentadoProd, setIntentadoProd] = useState(false);
  const [codigoRepetido, setCodigoRepetido] = useState(null);
  const [margen, setMargen] = useState(30); // % de ganancia sobre el costo (por defecto 30 %)
  const r2m = (x) => Math.round(x * 100) / 100;
  function cambiarCosto(v) {
    const costo = Number(v) || 0;
    setForm((f) => ({ ...f, costo, precio: costo > 0 ? r2m(costo * (1 + (Number(margen) || 0) / 100)) : f.precio }));
  }
  function cambiarMargen(v) {
    setMargen(v);
    const m = Number(v) || 0;
    setForm((f) => ({ ...f, precio: f.costo > 0 ? r2m(f.costo * (1 + m / 100)) : f.precio }));
  }
  function cambiarPrecio(v) {
    const precio = Number(v) || 0;
    setForm((f) => ({ ...f, precio }));
    if (form.costo > 0 && precio > 0) setMargen(r2m((precio / form.costo - 1) * 100));
  }

  const filtrados = productos.filter((p) => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return true;
    return p.nombre?.toLowerCase().includes(q) || p.codigo?.toLowerCase().includes(q);
  });

  function abrirNuevo() {
    setEditingId(null);
    setForm({ nombre: "", codigo: "", categoria: "", costo: 0, precio: 0, stock: 0, minimo: 2, caracteristicas: "" });
    setMargen(30);
    setIntentadoProd(false);
    setCodigoRepetido(null);
    setOpen(true);
  }
  function abrirEdicion(p) {
    setEditingId(p.id);
    setIntentadoProd(false);
    setCodigoRepetido(null);
    setMargen(p.costo > 0 && p.precio > 0 ? r2m((p.precio / p.costo - 1) * 100) : 30);
    setForm({ nombre: p.nombre, codigo: p.codigo || "", categoria: p.categoria || "", costo: p.costo || 0, precio: p.precio || 0, stock: p.stock || 0, minimo: p.minimo || 2, caracteristicas: p.caracteristicas || "" });
    setOpen(true);
  }

  function guardar() {
    setIntentadoProd(true);
    if (!form.nombre.trim()) return;
    const repetido = productoConCodigo(productos, form.codigo, editingId);
    if (repetido) { setCodigoRepetido(repetido); return; }
    if (editingId) {
      setProductos(productos.map((p) => (p.id === editingId ? { ...p, ...form } : p)));
    } else {
      setProductos([...productos, { id: uid(), ...form }]);
    }
    setEditingId(null);
    setOpen(false);
  }

  function eliminarProducto(p) {
    const stockTxt = Number(p.stock) > 0 ? `\n\nTodavía tiene ${p.stock} en existencia.` : "";
    if (!window.confirm(`¿Eliminar el producto "${p.nombre}"${p.codigo ? " (código " + p.codigo + ")" : ""}?\n\nLas facturas y cotizaciones que ya hizo NO se borran.\nEsta acción no se puede deshacer.${stockTxt}`)) return;
    setProductos(productos.filter((x) => x.id !== p.id));
  }

  function porCodigo(e) {
    if (e.key !== "Enter") return;
    const q = busqueda.trim().toLowerCase();
    const match = productos.find((p) => p.codigo?.toLowerCase() === q);
    if (match) { setBusqueda(""); abrirEdicion(match); }
  }

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Inventario</div><div className="hw-sub">{productos.length} productos en catálogo</div></div>
        <button className="hw-btn" onClick={abrirNuevo}><Plus size={15} /> Nuevo producto</button>
      </div>
      <div className="hw-panel" style={{ padding: 12, marginBottom: 12 }}>
        <input className="hw-input" placeholder="Buscar por nombre o código... (o escanea con el lector y presiona Enter)" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} onKeyDown={porCodigo} />
      </div>
      <div className="hw-panel">
        <table className="hw-table hw-t-inventario">
          <thead><tr><th>Producto</th><th>Código</th><th>Categoría</th><th>Costo</th><th>Precio</th><th>Stock</th><th></th></tr></thead>
          <tbody>
            {filtrados.map((p) => (
              <tr key={p.id} className={p.stock <= p.minimo ? "hw-lowstock-row" : ""}>
                <td>{p.nombre}</td>
                <td className="hw-mono">{p.codigo || "—"}</td>
                <td><span className="hw-chip" style={{ background: (CAT_COLORS[p.categoria] || "#8B93A1") + "22", color: CAT_COLORS[p.categoria] || "#6B7280" }}>{p.categoria}</span></td>
                <td>{money(p.costo)}</td>
                <td>{money(p.precio)}</td>
                <td>{p.stock <= p.minimo ? <span style={{ display: "flex", alignItems: "center", gap: 5, color: "var(--red)", fontWeight: 600 }}><AlertTriangle size={13} /> {p.stock}</span> : p.stock}</td>
                <td style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button className="hw-btn ghost small" onClick={() => abrirEdicion(p)}><Edit2 size={12} /> Editar</button>
                  <button className="hw-btn ghost small" onClick={() => setEtiquetaProducto(p)}><Printer size={12} /> Etiqueta</button>
                  <button className="hw-btn soft-red small" title="Eliminar producto" onClick={() => eliminarProducto(p)}><Trash2 size={12} /> Eliminar</button>
                </td>
              </tr>
            ))}
            {filtrados.length === 0 && <tr><td colSpan={7} className="hw-empty">Sin productos encontrados</td></tr>}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="hw-modal-overlay">
          <div className="hw-modal pro" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title"><Package size={20} /> {editingId ? "Editar producto" : "Nuevo producto"}</div><button className="hw-close" onClick={() => setOpen(false)}><X size={18} /></button></div>
            <div className="hw-pro-body">

              <div className="hw-sec">
                <div className="hw-sec-title"><Package size={14} /> Datos del producto</div>
                <div className="hw-sec-body">
                  {codigoRepetido && <AvisoCodigoRepetido producto={codigoRepetido} />}
                  <FieldRow label="Nombre *"><input className={"hw-input" + (intentadoProd && !form.nombre.trim() ? " hw-falta" : "")} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></FieldRow>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <FieldRow label="Código (barras o referencia)"><input className={"hw-input" + (codigoRepetido ? " hw-falta" : "")} placeholder="Escanea aquí o escribe el código..." value={form.codigo} onChange={(e) => { setForm({ ...form, codigo: e.target.value }); setCodigoRepetido(null); }} /></FieldRow>
                    <FieldRow label="Categoría">
              <select className="hw-select" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
                <option value="">Seleccionar...</option>
                <option>Cámaras</option><option>Acceso</option><option>Motores</option><option>Cerco eléctrico</option><option>Solar</option><option>Electrodomésticos</option><option>Eléctricos</option><option>Redes y cableado</option><option>Desarrollo / Software</option><option>Computación / Soporte técnico</option><option>Herramientas</option><option>Servicio de instalación y configuración</option><option>Materiales ferreteros</option><option>Barra de paso</option><option>Controles de acceso</option><option>Servidores</option><option>Accesorios de cámaras analógicas</option><option>Accesorios cámaras IP</option><option>Accesorios cámaras PTZ</option><option>Gabinetes servidores</option><option>Accesorios de telefonía</option><option>Otro</option>
              </select>
            </FieldRow>
                  </div>
                </div>
              </div>

              <div className="hw-sec">
                <div className="hw-sec-title"><Coins size={14} /> Precios y ganancia</div>
                <div className="hw-sec-body">
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                    <FieldRow label="Costo"><input className="hw-input" type="number" placeholder="0" value={form.costo === 0 ? "" : form.costo} onChange={(e) => cambiarCosto(e.target.value)} /></FieldRow>
                    <FieldRow label="% de ganancia"><input className="hw-input" type="number" value={margen} onChange={(e) => cambiarMargen(e.target.value)} /></FieldRow>
                    <FieldRow label="Precio de venta"><input className="hw-input" type="number" placeholder="0" value={form.precio === 0 ? "" : form.precio} onChange={(e) => cambiarPrecio(e.target.value)} /></FieldRow>
                  </div>
                  <div style={{ fontSize: 11.5, color: "var(--muted)", margin: "-4px 0 10px" }}>El precio se calcula solo con el costo y el %, pero puede escribirlo a mano.</div>
                  <div className="hw-total-box" style={{ marginBottom: 12 }}>
                    <span><span className="lbl">Precio de venta</span><br /><span className="val">{money(form.precio || 0)}</span></span>
                    <span style={{ textAlign: "right" }}><span className="lbl">Ganancia por unidad</span><br /><span className="val" style={{ color: (form.precio - form.costo) < 0 ? "#FF8A80" : "#7CE0A8" }}>{money((form.precio || 0) - (form.costo || 0))}</span></span>
                  </div>
                </div>
              </div>

              <div className="hw-sec">
                <div className="hw-sec-title"><ClipboardList size={14} /> Existencias</div>
                <div className="hw-sec-body">
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <FieldRow label="Stock inicial"><input className="hw-input" type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })} /></FieldRow>
                    <FieldRow label="Stock mínimo (alerta)"><input className="hw-input" type="number" value={form.minimo} onChange={(e) => setForm({ ...form, minimo: Number(e.target.value) })} /></FieldRow>
                  </div>
                </div>
              </div>

              <div className="hw-sec">
                <div className="hw-sec-title"><FileText size={14} /> Características</div>
                <div className="hw-sec-body">
                  <FieldRow label="Características / información adicional (opcional)">
                    <textarea className="hw-input" data-sin-mayuscula="true" rows={3} style={{ resize: "vertical", fontFamily: "inherit" }} placeholder="Ej. Resolución 4MP, visión nocturna 30m, incluye fuente de poder..." value={form.caracteristicas} onChange={(e) => setForm({ ...form, caracteristicas: e.target.value })} />
                  </FieldRow>
                </div>
              </div>

              <button className="hw-btn" style={{ width: "100%", justifyContent: "center", padding: "12px 15px", fontSize: 14 }} onClick={guardar}>{editingId ? "Actualizar producto" : "Guardar producto"}</button>
            </div>
          </div>
        </div>
      )}
      <EtiquetaPreview producto={etiquetaProducto} onClose={() => setEtiquetaProducto(null)} />
    </div>
  );
}

function CompraItemsEditor({ items, setItems, productos }) {
  const [abiertoIdx, setAbiertoIdx] = useState(null);

  function update(idx, field, value) {
    const next = [...items];
    next[idx] = { ...next[idx], [field]: value };
    setItems(next);
  }
  function addItem() {
    setItems([...items, { productoId: null, nombre: "", cantidad: 1, costoUnitario: 0 }]);
  }
  function removeItem(idx) {
    setItems(items.filter((_, i) => i !== idx));
  }
  function seleccionarProducto(idx, p) {
    const next = [...items];
    next[idx] = { productoId: p.id, nombre: p.nombre, cantidad: next[idx].cantidad || 1, costoUnitario: p.costo || 0 };
    setItems(next);
    setAbiertoIdx(null);
  }
  function alEscribir(idx, texto) {
    // Si el usuario cambia el texto a mano, ya no queda ligado a un producto existente
    const next = [...items];
    next[idx] = { ...next[idx], nombre: texto, productoId: null };
    setItems(next);
    setAbiertoIdx(idx);
  }
  function sugerenciasPara(texto) {
    const q = (texto || "").trim().toLowerCase();
    if (!q) return [];
    return productos.filter((p) => p.nombre?.toLowerCase().includes(q) || p.codigo?.toLowerCase().includes(q)).slice(0, 6);
  }

  return (
    <div>
      {items.map((it, idx) => {
        const sugs = abiertoIdx === idx ? sugerenciasPara(it.nombre) : [];
        return (
          <div className="hw-line-item" key={idx} style={{ position: "relative" }}>
            <input
              className="hw-input hw-li-nombre"
              placeholder="Nombre o código del producto..."
              value={it.nombre}
              onChange={(e) => alEscribir(idx, e.target.value)}
              onFocus={() => setAbiertoIdx(idx)}
              onBlur={() => setTimeout(() => setAbiertoIdx((v) => (v === idx ? null : v)), 150)}
            />
            {sugs.length > 0 && (
              <div className="hw-suggest" ref={traerAVista}>
                {sugs.map((p) => (
                  <div key={p.id} className="hw-suggest-item" onMouseDown={() => seleccionarProducto(idx, p)}>
                    <span>{p.nombre}</span>
                    {p.codigo && <span className="hw-suggest-code">{p.codigo}</span>}
                  </div>
                ))}
              </div>
            )}
            <input className="hw-input hw-li-cant" type="number" min={1} value={it.cantidad} onChange={(e) => update(idx, "cantidad", Number(e.target.value))} />
            <input className="hw-input hw-li-precio" type="number" value={it.costoUnitario} onChange={(e) => update(idx, "costoUnitario", Number(e.target.value))} />
            <div className="hw-li-actions">
              <button className="hw-close" onClick={() => removeItem(idx)}><X size={15} /></button>
            </div>
          </div>
        );
      })}
      <button className="hw-btn ghost small" onClick={addItem}><Plus size={13} /> Agregar línea</button>
      <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 6 }}>
        Si eliges un producto que ya tienes en Inventario, al guardar la compra se le suma el stock y se actualiza su costo automáticamente. Si escribes un nombre que no coincide con ningún producto existente, la línea queda guardada solo como referencia (no toca Inventario).
      </div>
    </div>
  );
}

function Compras({ compras, setCompras, productos, setProductos }) {
  const [busqCompra, setBusqCompra] = useState("");
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [suplidor, setSuplidor] = useState("");
  const [facturaSuplidor, setFacturaSuplidor] = useState("");
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));
  const [fechaVenc, setFechaVenc] = useState(new Date().toISOString().slice(0, 10));
  const [condiciones, setCondiciones] = useState("");
  const [vendedor, setVendedor] = useState("");
  const [telSuplidor, setTelSuplidor] = useState("");
  const [dirSuplidor, setDirSuplidor] = useState("");
  const [rncSuplidor, setRncSuplidor] = useState("");
  const [avisoSup, setAvisoSup] = useState("");
  const [intentado, setIntentado] = useState(false);
  const [tipoComp, setTipoComp] = useState("");
  const [encf, setEncf] = useState("");
  const [vencEncf, setVencEncf] = useState("");
  const [items, setItems] = useState([{ productoId: null, nombre: "", cantidad: 1, costoUnitario: 0 }]);

  // Suplidores ya registrados: se toman de las compras anteriores (el dato más reciente de cada uno)
  const claveSup = (t) => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const suplidoresGuardados = useMemo(() => {
    const mapa = new Map();
    [...compras].sort((a, b) => ((a.creadoEn || a.fecha || "")).localeCompare(b.creadoEn || b.fecha || "")).forEach((c) => {
      const nombre = (c.suplidor || "").trim();
      if (!nombre) return;
      const k = claveSup(nombre);
      const prev = mapa.get(k) || {};
      mapa.set(k, {
        nombre,
        rnc: c.rncSuplidor || prev.rnc || "",
        tel: c.telefonoSuplidor || prev.tel || "",
        dir: c.direccionSuplidor || prev.dir || "",
        vendedor: c.vendedor || prev.vendedor || "",
        condiciones: c.condicionesPago || prev.condiciones || "",
      });
    });
    return [...mapa.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [compras]);
  function elegirSuplidor(nombre) {
    const sp = suplidoresGuardados.find((x) => claveSup(x.nombre) === claveSup(nombre));
    if (!sp) { setAvisoSup(""); return; }
    setSuplidor(sp.nombre); setRncSuplidor(sp.rnc); setTelSuplidor(sp.tel); setDirSuplidor(sp.dir); setVendedor(sp.vendedor);
    setAvisoSup(!sp.rnc && !sp.tel && !sp.dir ? "Este suplidor todavía no tiene RNC, teléfono ni dirección guardados. Complételos ahora y, al guardar la compra, quedarán para la próxima vez." : "");
    if (sp.condiciones) { setCondiciones(sp.condiciones); const n = calcVenc(fecha, sp.condiciones); if (n) setFechaVenc(n); }
  }
  const TIPOS_COMP = [
    { v: "E31", t: "E31 · Factura de crédito fiscal electrónica" },
    { v: "E32", t: "E32 · Factura de consumo electrónica" },
    { v: "E33", t: "E33 · Nota de débito electrónica" },
    { v: "E34", t: "E34 · Nota de crédito electrónica" },
    { v: "E41", t: "E41 · Comprobante electrónico de compras" },
    { v: "E43", t: "E43 · Comprobante de gastos menores" },
    { v: "E44", t: "E44 · Regímenes especiales" },
    { v: "E45", t: "E45 · Comprobante gubernamental" },
    { v: "E46", t: "E46 · Exportaciones" },
    { v: "E47", t: "E47 · Pagos al exterior" },
    { v: "SIN", t: "Sin comprobante fiscal electrónico (recibo / otro)" },
  ];
  function cambiarTipoComp(v) {
    setTipoComp(v);
    if (v && v !== "SIN" && encf.length <= 3) setEncf(v);
    if (v === "SIN") { setEncf(""); setVencEncf(""); }
  }
  const CONDICIONES = [
    { v: "Contado", dias: 0 }, { v: "Crédito 8 días", dias: 8 }, { v: "Crédito 15 días", dias: 15 },
    { v: "Crédito 30 días", dias: 30 }, { v: "Crédito 45 días", dias: 45 }, { v: "Crédito 60 días", dias: 60 },
    { v: "Crédito 90 días", dias: 90 }, { v: "Otra", dias: null },
  ];
  // Al elegir las condiciones o cambiar la fecha de compra, la fecha de vencimiento se calcula sola (se puede ajustar a mano)
  function calcVenc(f, cond) {
    const c = CONDICIONES.find((x) => x.v === cond);
    if (!c || c.dias === null || !f) return null;
    const d = new Date(f + "T12:00:00"); d.setDate(d.getDate() + c.dias);
    return d.toISOString().slice(0, 10);
  }
  function cambiarCondiciones(v) { setCondiciones(v); const n = calcVenc(fecha, v); if (n) setFechaVenc(n); }
  function cambiarFechaCompra(f) { setFecha(f); const n = calcVenc(f, condiciones); if (n) setFechaVenc(n); else if (fechaVenc < f) setFechaVenc(f); }

  const totalItems = items.reduce((s, i) => s + (Number(i.cantidad) || 0) * (Number(i.costoUnitario) || 0), 0);

  function abrirNueva() {
    setEditingId(null);
    setSuplidor("");
    setFacturaSuplidor("");
    setFecha(new Date().toISOString().slice(0, 10));
    setFechaVenc(new Date().toISOString().slice(0, 10));
    setIntentado(false);
    setAvisoSup("");
    setTipoComp(""); setEncf(""); setVencEncf("");
    setCondiciones(""); setVendedor(""); setTelSuplidor(""); setDirSuplidor(""); setRncSuplidor("");
    setItems([{ productoId: null, nombre: "", cantidad: 1, costoUnitario: 0 }]);
    setOpen(true);
  }

  function guardar() {
    const validos = items.filter((i) => i.nombre.trim() && i.cantidad > 0);
    setIntentado(true);
    if (!suplidor.trim()) { alert("Escribe el nombre del suplidor antes de guardar."); return; }
    if (!fecha) { alert("Escribe la fecha de compra."); return; }
    if (!condiciones) { alert("Elige las condiciones de pago."); return; }
    if (!tipoComp) { alert("Elige el tipo de factura o comprobante."); return; }
    if (tipoComp !== "SIN") {
      if (!/^E\d{12}$/.test(encf)) { alert("El e-NCF debe tener 13 caracteres: la letra E y 12 números (por ejemplo E310000000001)."); return; }
      if (encf.slice(0, 3) !== tipoComp) { alert("El e-NCF empieza con " + encf.slice(0, 3) + " pero el tipo elegido es " + tipoComp + ". Revisa cuál es el correcto."); return; }
      if (!vencEncf) { alert("Escribe la fecha de vencimiento del e-NCF."); return; }
    }
    if (!fechaVenc) { alert("Escribe la fecha de vencimiento."); return; }
    if (fechaVenc < fecha) { alert("La fecha de vencimiento no puede ser anterior a la fecha de compra."); return; }
    if (!vendedor.trim()) { alert("Escribe el nombre del vendedor o vendedora."); return; }
    if (validos.length === 0) { alert("Agrega al menos un producto con cantidad antes de guardar."); return; }

    const compra = {
      id: uid(),
      suplidor: suplidor.trim(),
      facturaSuplidor: facturaSuplidor.trim(),
      fecha,
      fechaVencimiento: fechaVenc,
      condicionesPago: condiciones,
      tipoComprobante: tipoComp,
      encf: tipoComp === "SIN" ? "" : encf,
      fechaVencEncf: tipoComp === "SIN" ? null : vencEncf,
      vendedor: vendedor.trim(),
      telefonoSuplidor: telSuplidor.trim(),
      direccionSuplidor: dirSuplidor.trim(),
      rncSuplidor: rncSuplidor.trim(),
      items: validos,
      total: totalItems,
      creadoEn: new Date().toISOString(),
    };
    setCompras([...compras, compra]);

    // Actualiza stock y costo de los productos ligados a las líneas de esta compra
    const ajustes = {};
    validos.forEach((i) => {
      if (!i.productoId) return;
      const prev = ajustes[i.productoId] || { sumaStock: 0, costoUnitario: i.costoUnitario };
      ajustes[i.productoId] = { sumaStock: prev.sumaStock + Number(i.cantidad), costoUnitario: i.costoUnitario };
    });
    if (Object.keys(ajustes).length > 0) {
      setProductos(productos.map((p) => {
        const a = ajustes[p.id];
        if (!a) return p;
        return { ...p, stock: (p.stock || 0) + a.sumaStock, costo: a.costoUnitario };
      }));
    }

    setOpen(false);
  }

  const totalGeneral = compras.reduce((s, c) => s + (c.total || 0), 0);

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Compras a suplidores</div><div className="hw-sub">Registra lo que compras para calcular tu costo real y ganancia</div></div>
      </div>

      <div className="hw-grid" style={{ marginBottom: 16 }}>
        <div className="hw-card">
          <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--accent-soft)" }}><ShoppingCart size={17} color="var(--accent2)" /></div></div>
          <div className="hw-kpi-label">Compras registradas</div>
          <div className="hw-kpi-value">{compras.length}</div>
        </div>
        <div className="hw-card">
          <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--red-soft)" }}><Wallet size={17} color="var(--red)" /></div></div>
          <div className="hw-kpi-label">Total comprado (histórico)</div>
          <div className="hw-kpi-value">{money(totalGeneral)}</div>
        </div>
        <div role="button" tabIndex={0} onClick={abrirNueva} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrirNueva(); } }}
          className="hw-card hw-card-accion" style={{ cursor: "pointer" }}>
          <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--accent-soft)" }}><Plus size={17} color="var(--accent)" /></div></div>
          <div className="hw-kpi-label" style={{ color: "var(--muted)" }}>Registrar</div>
          <div className="hw-kpi-value" style={{ color: "var(--accent)", fontSize: 18 }}>Nueva compra</div>
        </div>
      </div>

      <div className="hw-panel">
        <div className="hw-search" style={{ width: "calc(100% - 28px)", maxWidth: 620, margin: "12px 14px 10px" }}>
          <Search size={14} color="var(--muted)" />
          <input placeholder="Buscar por factura, e-NCF, RNC o suplidor..." value={busqCompra} onChange={(e) => setBusqCompra(e.target.value)} />
          {busqCompra && <button className="hw-btn ghost small" onClick={() => setBusqCompra("")}>Limpiar</button>}
        </div>
        <table className="hw-table hw-t-compras">
          <thead><tr><th>Fecha compra</th><th>Vence</th><th>Suplidor</th><th>Condiciones</th><th>Factura/recibo</th><th>Productos</th><th>Total</th></tr></thead>
          <tbody>
            {[...compras].filter((c) => coincideBusqueda(`${c.facturaSuplidor || ""} ${c.encf || ""} ${c.suplidor || ""} ${c.rncSuplidor || ""} ${c.vendedor || ""}`, busqCompra)).sort((a, b) => (b.creadoEn || "").localeCompare(a.creadoEn || "")).map((c) => (
              <tr key={c.id}>
                <td>{fmtFecha(c.fecha)}</td>
                <td>{c.fechaVencimiento ? fmtFecha(c.fechaVencimiento) : "—"}</td>
                <td>
                  {c.suplidor}
                  {(c.rncSuplidor || c.vendedor || c.telefonoSuplidor || c.direccionSuplidor) && (
                    <div style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.4, marginTop: 2 }}>
                      {c.rncSuplidor && <div>RNC: {c.rncSuplidor}</div>}
                      {c.vendedor && <div>Vendedor/a: {c.vendedor}</div>}
                      {c.telefonoSuplidor && <div>Tel: {c.telefonoSuplidor}</div>}
                      {c.direccionSuplidor && <div>{c.direccionSuplidor}</div>}
                    </div>
                  )}
                </td>
                <td>{c.condicionesPago || "—"}</td>
                <td className="hw-mono">
                  {c.facturaSuplidor || (c.encf ? "" : "—")}
                  {c.encf && (
                    <div style={{ fontSize: 11, lineHeight: 1.4 }}>
                      e-NCF: {c.encf}
                      <div style={{ color: "var(--muted)", fontFamily: "inherit" }}>{c.tipoComprobante === "E31" ? "Crédito fiscal" : c.tipoComprobante}{c.fechaVencEncf ? " · vence " + fmtFecha(c.fechaVencEncf) : ""}</div>
                    </div>
                  )}
                </td>
                <td>{(c.items || []).map((i) => i.nombre).join(", ")}</td>
                <td>{money(c.total)}</td>
              </tr>
            ))}
            {compras.length === 0 && <tr><td colSpan={7} className="hw-empty">Aún no has registrado ninguna compra</td></tr>}
            {compras.length > 0 && busqCompra && !compras.some((c) => coincideBusqueda(`${c.facturaSuplidor || ""} ${c.encf || ""} ${c.suplidor || ""} ${c.rncSuplidor || ""} ${c.vendedor || ""}`, busqCompra)) && <tr><td colSpan={7} className="hw-empty">No se encontró ninguna compra con ese número o suplidor</td></tr>}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="hw-modal-overlay">
          <div className="hw-modal pro" style={{ maxWidth: 680, maxHeight: "92vh" }} onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title"><ShoppingCart size={20} /> Nueva compra a suplidor</div><button className="hw-close" onClick={() => setOpen(false)}><X size={18} /></button></div>
            <div className="hw-pro-body">

              <div className="hw-sec">
                <div className="hw-sec-title"><Briefcase size={14} /> Datos del suplidor</div>
                <div className="hw-sec-body">
                  {suplidoresGuardados.length > 0 && (
                    <FieldRow label="Elegir un suplidor ya registrado">
                      <select className="hw-select" value="" onChange={(e) => elegirSuplidor(e.target.value)}>
                        <option value="">— Elegir de la lista ({suplidoresGuardados.length}) o escribir uno nuevo abajo —</option>
                        {suplidoresGuardados.map((x) => <option key={x.nombre} value={x.nombre}>{x.nombre}</option>)}
                      </select>
                    </FieldRow>
                  )}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <FieldRow label="Suplidor *">
                      <input className={"hw-input" + (intentado && !suplidor.trim() ? " hw-falta" : "")} list="lista-suplidores" value={suplidor} placeholder="Nombre del suplidor"
                        onChange={(e) => { setSuplidor(e.target.value); elegirSuplidor(e.target.value); }} />
                      <datalist id="lista-suplidores">{suplidoresGuardados.map((x) => <option key={x.nombre} value={x.nombre} />)}</datalist>
                    </FieldRow>
                    {avisoSup && <div style={{ gridColumn: "1 / -1", fontSize: 12, color: "#9A5B00", background: "#FFF4DC", border: "1px solid #F0D79A", borderRadius: 8, padding: "7px 10px", margin: "-4px 0 10px" }}>{avisoSup}</div>}
                    <FieldRow label="RNC del suplidor"><input className="hw-input" value={rncSuplidor} onChange={(e) => setRncSuplidor(e.target.value)} placeholder="Ej: 1-31-12345-6" /></FieldRow>
                    <FieldRow label="Teléfono del suplidor"><input className="hw-input" value={telSuplidor} onChange={(e) => setTelSuplidor(e.target.value)} placeholder="Ej: 809-000-0000" /></FieldRow>
                    <FieldRow label="Vendedor o vendedora de la tienda *"><input className={"hw-input" + (intentado && !vendedor.trim() ? " hw-falta" : "")} value={vendedor} onChange={(e) => setVendedor(e.target.value)} placeholder="Quién atendió la compra" /></FieldRow>
                  </div>
                  <FieldRow label="Dirección del suplidor"><input className="hw-input" value={dirSuplidor} onChange={(e) => setDirSuplidor(e.target.value)} placeholder="Calle, sector, ciudad" /></FieldRow>
                </div>
              </div>

              <div className="hw-sec">
                <div className="hw-sec-title"><FileText size={14} /> Comprobante fiscal</div>
                <div className="hw-sec-body">
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <FieldRow label="Tipo de factura o comprobante *">
                      <select className={"hw-select" + (intentado && !tipoComp ? " hw-falta" : "")} value={tipoComp} onChange={(e) => cambiarTipoComp(e.target.value)}>
                        <option value="">— Elegir —</option>
                        {TIPOS_COMP.map((t) => <option key={t.v} value={t.v}>{t.t}</option>)}
                      </select>
                    </FieldRow>
                    <FieldRow label="Factura o recibo del suplidor (opcional)"><input className="hw-input" value={facturaSuplidor} onChange={(e) => setFacturaSuplidor(e.target.value)} /></FieldRow>
                    {tipoComp && tipoComp !== "SIN" && (
                      <>
                        <FieldRow label="e-NCF *"><input className={"hw-input hw-mono" + (intentado && !/^E\d{12}$/.test(encf) ? " hw-falta" : "")} value={encf} maxLength={13} placeholder="E310000000001" onChange={(e) => setEncf(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} /></FieldRow>
                        <FieldRow label="Fecha de vencimiento del e-NCF *"><input className={"hw-input" + (intentado && !vencEncf ? " hw-falta" : "")} type="date" value={vencEncf} onChange={(e) => setVencEncf(e.target.value)} /></FieldRow>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="hw-sec">
                <div className="hw-sec-title"><Clock size={14} /> Fechas y condiciones de pago</div>
                <div className="hw-sec-body">
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                    <FieldRow label="Fecha de compra *"><input className="hw-input" type="date" value={fecha} onChange={(e) => cambiarFechaCompra(e.target.value)} /></FieldRow>
                    <FieldRow label="Condiciones de pago *">
                      <select className={"hw-select" + (intentado && !condiciones ? " hw-falta" : "")} value={condiciones} onChange={(e) => cambiarCondiciones(e.target.value)}>
                        <option value="">— Elegir —</option>
                        {CONDICIONES.map((c) => <option key={c.v} value={c.v}>{c.v}</option>)}
                      </select>
                    </FieldRow>
                    <FieldRow label="Fecha de vencimiento *"><input className="hw-input" type="date" value={fechaVenc} min={fecha} onChange={(e) => setFechaVenc(e.target.value)} /></FieldRow>
                  </div>
                </div>
              </div>

              <div className="hw-sec">
                <div className="hw-sec-title"><Package size={14} /> Productos comprados</div>
                <div className="hw-sec-body">
                  <div className="hw-items-head"><span>Producto</span><span>Cant.</span><span>Costo unit.</span><span style={{ width: 28 }} /></div>
                  <CompraItemsEditor items={items} setItems={setItems} productos={productos} />
                </div>
              </div>

              <div className="hw-total-box"><span className="lbl">Total de la compra</span><span className="val">{money(totalItems)}</span></div>
              <button className="hw-btn" style={{ width: "100%", justifyContent: "center", padding: "12px 15px", fontSize: 14 }} onClick={guardar}>Guardar compra</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const CATEGORIAS_GASTO = ["Servicios (luz, agua, internet)", "Alquiler", "Nómina", "Combustible/Transporte", "Mantenimiento", "Impuestos", "Almuerzo", "Desayuno", "Cena", "Placeres", "Recarga paquetico", "Materiales ferreteros", "Préstamos diversos", "Herrería", "Gomera", "Repuestos y accesorios", "Colegio Jefferson H.", "Escolares Jefferson", "Niño Jesús Jefferson", "Otros Jefferson", "Otro"];

// Los gastos se agrupan en "cortes" mensuales que cierran el día 2 de cada mes:
// un corte va del día 2 de un mes al día 1 del mes siguiente (inclusive). Esto se
// calcula al vuelo a partir de la fecha de cada gasto, así que aplica automáticamente
// a todos los gastos ya registrados, sin tener que tocar nada en la base de datos.
const DIA_CORTE = 2;
const MESES_CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function obtenerPeriodoCorte(fechaStr) {
  if (!fechaStr) return null;
  const [y, m, d] = fechaStr.split("-").map(Number);
  if (!y || !m || !d) return null;
  let inicioAnio = y;
  let inicioMes = m; // 1-12
  if (d < DIA_CORTE) {
    inicioMes -= 1;
    if (inicioMes === 0) { inicioMes = 12; inicioAnio -= 1; }
  }
  let finAnio = inicioAnio;
  let finMes = inicioMes + 1;
  if (finMes === 13) { finMes = 1; finAnio += 1; }
  const pad = (n) => String(n).padStart(2, "0");
  const key = `${inicioAnio}-${pad(inicioMes)}`;
  const label = `${pad(DIA_CORTE)} ${MESES_CORTO[inicioMes - 1]} – 01 ${MESES_CORTO[finMes - 1]} ${finAnio}`;
  return { key, label, inicioAnio, inicioMes };
}

function Gastos({ gastos, setGastos, cuentasBancarias = [], movimientosBancarios = [], setMovimientosBancarios }) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [concepto, setConcepto] = useState("");
  const [categoria, setCategoria] = useState(CATEGORIAS_GASTO[0]);
  const [tipoGasto, setTipoGasto] = useState("empresa");
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));
  const [metodo, setMetodo] = useState("Transferencia");
  const [nota, setNota] = useState("");
  const [direccionG, setDireccionG] = useState("");
  const [rncG, setRncG] = useState("");
  const [tipoCompG, setTipoCompG] = useState("");
  const [ncfG, setNcfG] = useState("");
  const [vencNcfG, setVencNcfG] = useState("");
  const hayComprobante = !!tipoCompG && !tipoCompG.startsWith("Sin comprobante");
  const [telG, setTelG] = useState("");
  const [avisoLugar, setAvisoLugar] = useState("");

  // Lugares ya usados: se toman de los gastos anteriores (RNC, teléfono y dirección más recientes de cada uno)
  const claveLugar = (t) => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const lugaresGuardados = useMemo(() => {
    const mapa = new Map();
    [...gastos].sort((a, b) => (a.creadoEn || a.fecha || "").localeCompare(b.creadoEn || b.fecha || "")).forEach((g) => {
      const nombre = (g.concepto || "").trim();
      if (!nombre) return;
      const k = claveLugar(nombre);
      const prev = mapa.get(k) || {};
      mapa.set(k, { nombre, rnc: g.rnc || prev.rnc || "", tel: g.telefono || prev.tel || "", dir: g.direccion || prev.dir || "" });
    });
    // Solo cuentan como "lugares registrados" los que tienen RNC, teléfono o dirección guardados
    return [...mapa.values()].filter((l) => l.rnc || l.tel || l.dir).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [gastos]);
  function elegirLugar(nombre) {
    if (editingId) return;
    const l = lugaresGuardados.find((x) => claveLugar(x.nombre) === claveLugar(nombre));
    if (!l) { setAvisoLugar(""); return; }
    setRncG(l.rnc); setTelG(l.tel); setDireccionG(l.dir);
    setAvisoLugar(l.rnc || l.tel || l.dir ? "Datos del lugar cargados de un gasto anterior. Escribe el tipo de comprobante de este gasto." : "");
  }
  const TIPOS_COMP_GASTO = ["Factura de crédito fiscal electrónica (e-CF E31)", "Factura de crédito fiscal (B01 / E31)", "Factura de consumo (B02 / E32)", "Comprobante de proveedor informal (B11 / E41)", "Comprobante de gastos menores (B13 / E43)", "Régimen especial (B14 / E44)", "Comprobante gubernamental (B15 / E45)", "Sin comprobante (solo recibo o ticket)"];
  const [leyendoFoto, setLeyendoFoto] = useState(false);
  const [avisoFoto, setAvisoFoto] = useState("");
  const [filtroCorte, setFiltroCorte] = useState("todos");
  const fotoInputRef = useRef(null);

  // Carga la librería de lectura de texto (Tesseract.js) desde internet la
  // primera vez que se usa, para no hacer la app más pesada si nunca se usa esto.
  function cargarLectorTexto() {
    return new Promise((resolve, reject) => {
      if (window.Tesseract) { resolve(window.Tesseract); return; }
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.0.4/dist/tesseract.min.js";
      script.onload = () => resolve(window.Tesseract);
      script.onerror = () => reject(new Error("No se pudo cargar el lector de fotos. Revisa tu conexión a internet e intenta de nuevo."));
      document.body.appendChild(script);
    });
  }

  function numeroDeTexto(str) {
    const n = parseFloat(str.replace(/,/g, ""));
    return isNaN(n) ? null : n;
  }

  // Intenta adivinar el nombre del lugar (primera línea con letras de verdad)
  // y el total (busca la palabra "total" y el número más a la derecha en esa
  // línea; si no encuentra ninguna línea así, usa el número más grande del recibo).
  function extraerDatosDeRecibo(texto) {
    const lineas = texto.split("\n").map((l) => l.trim()).filter(Boolean);
    let lugar = "";
    for (const linea of lineas) {
      const soloLetras = linea.replace(/[^a-zA-ZÀ-ÿ\s]/g, "").trim();
      if (soloLetras.length >= 3) {
        lugar = linea.replace(/[^\w\sÀ-ÿ.,&-]/g, "").trim();
        break;
      }
    }
    const patronNumero = /\d{1,3}(?:,\d{3})*(?:\.\d{2})?/g;
    const candidatos = [];
    lineas.forEach((linea) => {
      const limpio = linea.toLowerCase();
      if (limpio.includes("total") && !limpio.includes("subtotal")) {
        const coincidencias = linea.match(patronNumero);
        if (coincidencias) {
          const n = numeroDeTexto(coincidencias[coincidencias.length - 1]);
          if (n !== null) candidatos.push(n);
        }
      }
    });
    let total = candidatos.length ? Math.max(...candidatos) : null;
    if (total === null) {
      const todos = texto.match(patronNumero) || [];
      const numeros = todos.map(numeroDeTexto).filter((n) => n !== null);
      if (numeros.length) total = Math.max(...numeros);
    }
    return { lugar, total };
  }

  async function leerFoto(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAvisoFoto("");
    setLeyendoFoto(true);
    try {
      const Tesseract = await cargarLectorTexto();
      const { data } = await Tesseract.recognize(file, "spa");
      const { lugar, total } = extraerDatosDeRecibo(data.text || "");
      if (lugar) setConcepto(lugar);
      if (total !== null) setMonto(String(total));
      if (!lugar && total === null) {
        setAvisoFoto("No se pudo leer bien la foto. Intenta con mejor luz, más cerca y sin inclinación, o escribe los datos a mano.");
      } else {
        setAvisoFoto("Detectado automáticamente — revisa que el lugar y el monto estén correctos antes de guardar.");
      }
    } catch (err) {
      console.error(err);
      setAvisoFoto("No se pudo leer la foto: " + err.message);
    }
    setLeyendoFoto(false);
  }

  function abrirNueva() {
    setEditingId(null);
    setConcepto("");
    setCategoria(CATEGORIAS_GASTO[0]);
    setTipoGasto(esGastoPersonal({ categoria: CATEGORIAS_GASTO[0] }) ? "personal" : "empresa");
    setMonto("");
    setFecha(new Date().toISOString().slice(0, 10));
    setMetodo("Transferencia");
    setNota("");
    setDireccionG(""); setRncG(""); setTipoCompG(""); setNcfG(""); setVencNcfG(""); setTelG(""); setAvisoLugar("");
    setAvisoFoto("");
    setOpen(true);
  }

  function abrirEdicion(g) {
    setEditingId(g.id);
    setConcepto(g.concepto);
    setCategoria(g.categoria || CATEGORIAS_GASTO[0]);
    setTipoGasto(esGastoPersonal({ categoria: g.categoria || CATEGORIAS_GASTO[0] }) ? "personal" : "empresa");
    setMonto(String(g.monto));
    setFecha(g.fecha);
    setMetodo(g.metodo);
    setNota(g.nota || "");
    setDireccionG(g.direccion || ""); setRncG(g.rnc || ""); setTipoCompG(g.tipoComprobante || ""); setNcfG(g.ncf || ""); setVencNcfG(g.fechaVencComprobante || ""); setTelG(g.telefono || ""); setAvisoLugar("");
    setAvisoFoto("");
    setOpen(true);
  }

  // Mantiene sincronizado el movimiento automático en Bancos para este gasto:
  // lo agrega si corresponde (transferencia) y no existía, lo actualiza si el
  // monto/descripción cambió, o lo quita si ya no corresponde (pasó a Efectivo).
  function sincronizarMovimiento(gastoId, metodoFinal, montoFinal, descripcionFinal) {
    if (!setMovimientosBancarios) return;
    const movExistente = movimientosBancarios.find((m) => m.gastoId === gastoId);
    const conCredito = metodoFinal === "Tarjeta de crédito";
    const corresponde = metodoFinal === "Transferencia" || metodoFinal === "Tarjeta de débito" || conCredito;
    // Tarjeta de crédito: es un "Cargo" a la tarjeta del negocio (sube lo que se debe). Los demás rebajan la cuenta predeterminada.
    const tipoMov = conCredito ? "Cargo" : metodoFinal === "Tarjeta de débito" ? "Pago de gasto (tarjeta de débito)" : "Pago de gasto (transferencia)";
    const cuentaDestino = conCredito
      ? (cuentasBancarias.find((c) => c.esPredeterminada && esCuentaCredito(c)) || cuentasBancarias.find((c) => esCuentaCredito(c)))
      : (cuentasBancarias.find((c) => c.esPredeterminada) || cuentasBancarias.find((c) => !esCuentaCredito(c)));
    if (corresponde && !movExistente) {
      if (cuentaDestino) {
        setMovimientosBancarios([...movimientosBancarios, {
          id: uid(), cuentaId: cuentaDestino.id, tipo: tipoMov, monto: Number(montoFinal),
          descripcion: descripcionFinal, fechaHora: new Date().toISOString(), gastoId,
        }]);
      } else if (conCredito) {
        alert("El gasto se guardó, pero no se pudo cargar a una tarjeta porque todavía no tienes ninguna cuenta de tipo Crédito. Ve a la opción \"Bancos\" y crea la tarjeta de crédito del negocio.");
      } else {
        alert("El gasto se guardó, pero no se pudo debitar en Bancos porque todavía no tienes ninguna cuenta bancaria creada. Ve a la opción \"Bancos\" y crea una cuenta.");
      }
    } else if (corresponde && movExistente && (Number(movExistente.monto) !== Number(montoFinal) || movExistente.descripcion !== descripcionFinal || movExistente.tipo !== tipoMov)) {
      setMovimientosBancarios(movimientosBancarios.map((m) => (m.id === movExistente.id ? { ...m, monto: Number(montoFinal), descripcion: descripcionFinal, tipo: tipoMov, cuentaId: cuentaDestino ? cuentaDestino.id : m.cuentaId } : m)));
    } else if (!corresponde && movExistente) {
      setMovimientosBancarios(movimientosBancarios.filter((m) => m.id !== movExistente.id));
    }
  }

  function guardar() {
    if (!concepto.trim()) { alert("Escribe en qué se pagó este gasto."); return; }
    if (!monto || Number(monto) <= 0) { alert("Escribe un monto válido."); return; }
    if (tipoCompG.includes("electrónica") && ncfG.trim() && !/^E\d{12}$/.test(ncfG.trim())) { alert("El e-NCF debe tener 13 caracteres: la letra E y 12 números (por ejemplo E310000000001)."); return; }
    const descripcion = `Gasto: ${concepto.trim()}`;
    if (editingId) {
      setGastos(gastos.map((g) => (g.id === editingId ? {
        ...g, concepto: concepto.trim(), categoria, tipoGasto, monto: Number(monto), fecha, metodo, nota: nota.trim(),
        direccion: direccionG.trim(), rnc: rncG.trim(), telefono: telG.trim(), tipoComprobante: tipoCompG, ncf: hayComprobante ? ncfG.trim() : "", fechaVencComprobante: hayComprobante && vencNcfG ? vencNcfG : null,
      } : g)));
      sincronizarMovimiento(editingId, metodo, Number(monto), descripcion);
    } else {
      const nuevo = {
        id: uid(), concepto: concepto.trim(), categoria, tipoGasto, monto: Number(monto), fecha,
        creadoEn: new Date().toISOString(), metodo, nota: nota.trim(),
        direccion: direccionG.trim(), rnc: rncG.trim(), telefono: telG.trim(), tipoComprobante: tipoCompG, ncf: hayComprobante ? ncfG.trim() : "", fechaVencComprobante: hayComprobante && vencNcfG ? vencNcfG : null,
      };
      setGastos([...gastos, nuevo]);
      sincronizarMovimiento(nuevo.id, metodo, Number(monto), descripcion);
    }
    setOpen(false);
    setEditingId(null);
  }

  function eliminar(id) {
    if (!window.confirm("¿Eliminar este gasto? Si tenía un movimiento automático en Bancos, también se quitará de ahí.")) return;
    setGastos(gastos.filter((g) => g.id !== id));
    if (setMovimientosBancarios) {
      setMovimientosBancarios(movimientosBancarios.filter((m) => m.gastoId !== id));
    }
  }

  const totalGeneral = gastos.reduce((s, g) => s + (Number(g.monto) || 0), 0);
  const periodoActual = obtenerPeriodoCorte(new Date().toISOString().slice(0, 10));
  const totalCorteActual = gastos.filter((g) => obtenerPeriodoCorte(g.fecha)?.key === periodoActual?.key).reduce((s, g) => s + (Number(g.monto) || 0), 0);

  // Agrupa TODOS los gastos (incluyendo los que ya estaban registrados antes de
  // este cambio) en sus cortes correspondientes, del más reciente al más viejo.
  const cortesMap = {};
  gastos.forEach((g) => {
    const periodo = obtenerPeriodoCorte(g.fecha);
    if (!periodo) return;
    if (!cortesMap[periodo.key]) cortesMap[periodo.key] = { ...periodo, total: 0, cantidad: 0 };
    cortesMap[periodo.key].total += Number(g.monto) || 0;
    cortesMap[periodo.key].cantidad += 1;
  });
  const cortes = Object.values(cortesMap).sort((a, b) => b.key.localeCompare(a.key));

  const gastosFiltrados = filtroCorte === "todos" ? gastos : gastos.filter((g) => obtenerPeriodoCorte(g.fecha)?.key === filtroCorte);

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Gastos</div><div className="hw-sub">Servicios, pagos y otros gastos del negocio — si es por transferencia, se debita solo de tu cuenta predeterminada</div></div>
      </div>

      <div className="hw-grid" style={{ marginBottom: 16 }}>
        <div className="hw-card">
          <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--red-soft)" }}><Wallet size={17} color="var(--red)" /></div></div>
          <div className="hw-kpi-label">Gastado en el corte actual</div>
          <div className="hw-kpi-value">{money(totalCorteActual)}</div>
          <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 2 }}>{periodoActual?.label}</div>
        </div>
        <div className="hw-card">
          <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--accent-soft)" }}><Coins size={17} color="var(--accent2)" /></div></div>
          <div className="hw-kpi-label">Total histórico</div>
          <div className="hw-kpi-value">{money(totalGeneral)}</div>
        </div>
        <div role="button" tabIndex={0} onClick={abrirNueva} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrirNueva(); } }}
          className="hw-card hw-card-accion" style={{ cursor: "pointer" }}>
          <div className="hw-kpi-top"><div className="hw-kpi-icon" style={{ background: "var(--accent-soft)" }}><Plus size={17} color="var(--accent)" /></div></div>
          <div className="hw-kpi-label" style={{ color: "var(--muted)" }}>Registrar</div>
          <div className="hw-kpi-value" style={{ color: "var(--accent)", fontSize: 18 }}>Nuevo gasto</div>
        </div>
      </div>

      <div className="hw-panel" style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 700, padding: "12px 14px 4px" }}>Cortes mensuales (cierran el día {DIA_CORTE} de cada mes)</div>
        <table className="hw-table">
          <thead><tr><th>Período</th><th>Gastos</th><th>Total</th><th></th></tr></thead>
          <tbody>
            {cortes.map((c) => (
              <tr key={c.key}>
                <td>{c.label} {c.key === periodoActual?.key && <span className="hw-badge blue" style={{ marginLeft: 6 }}>Actual</span>}</td>
                <td>{c.cantidad}</td>
                <td>{money(c.total)}</td>
                <td>
                  <button className="hw-btn ghost small" onClick={() => setFiltroCorte(c.key)}>Ver gastos</button>
                </td>
              </tr>
            ))}
            {cortes.length === 0 && <tr><td colSpan={4} className="hw-empty">Aún no hay cortes para mostrar</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="hw-panel">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px 4px", flexWrap: "wrap", gap: 8 }}>
          <div style={{ fontWeight: 700 }}>
            {filtroCorte === "todos" ? "Todos los gastos" : `Gastos del corte: ${cortesMap[filtroCorte]?.label || filtroCorte}`}
          </div>
          {filtroCorte !== "todos" && <button className="hw-btn ghost small" onClick={() => setFiltroCorte("todos")}>Ver todos</button>}
        </div>
        <table className="hw-table">
          <thead><tr><th>Fecha</th><th>Lugar del consumo</th><th>Categoría</th><th>Método</th><th>Monto</th><th></th></tr></thead>
          <tbody>
            {[...gastosFiltrados].sort((a, b) => (b.creadoEn || "").localeCompare(a.creadoEn || "")).map((g) => (
              <tr key={g.id}>
                <td>{fmtFecha(g.fecha)}</td>
                <td>
                  {g.concepto}
                  {(g.rnc || g.direccion || g.tipoComprobante) && (
                    <div style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.4, marginTop: 2 }}>
                      {g.rnc && <div>RNC: {g.rnc}</div>}
                      {g.tipoComprobante && <div>{g.tipoComprobante}</div>}
                      {g.ncf && <div>{g.tipoComprobante && g.tipoComprobante.includes("electrónica") ? "e-NCF" : "NCF"}: <span className="hw-mono">{g.ncf}</span>{g.fechaVencComprobante ? " · vence " + fmtFecha(g.fechaVencComprobante) : ""}</div>}
                      {g.direccion && <div>{g.direccion}</div>}
                    </div>
                  )}
                </td>
                <td>{g.categoria}{esGastoPersonal(g) && <span className="hw-badge" style={{ marginLeft: 6, background: "#EFE6FA", color: "#6B3FA0" }}>Personal</span>}</td>
                <td>{g.metodo}{(g.metodo === "Transferencia" || g.metodo === "Tarjeta de débito" || g.metodo === "Tarjeta de crédito") && <span className="hw-badge blue" style={{ marginLeft: 6 }}>Auto</span>}</td>
                <td>{money(g.monto)}</td>
                <td style={{ display: "flex", gap: 6 }}>
                  <button className="hw-btn ghost small" onClick={() => abrirEdicion(g)}><Edit2 size={13} /></button>
                  <button className="hw-btn ghost small" onClick={() => eliminar(g.id)}><X size={13} /></button>
                </td>
              </tr>
            ))}
            {gastosFiltrados.length === 0 && <tr><td colSpan={6} className="hw-empty">Aún no has registrado ningún gasto</td></tr>}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="hw-modal-overlay">
          <div className="hw-modal pro" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title">{editingId ? "Editar gasto" : "Nuevo gasto"}</div><button className="hw-close" onClick={() => setOpen(false)}><X size={18} /></button></div>
            <div className="hw-pro-body">
              <div className="hw-sec"><div className="hw-sec-title"><Camera size={14} /> Recibo (opcional)</div><div className="hw-sec-body">
            <input ref={fotoInputRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={leerFoto} />
            <button
              className="hw-btn ghost"
              style={{ width: "100%", justifyContent: "center", marginBottom: 10 }}
              disabled={leyendoFoto}
              onClick={() => fotoInputRef.current?.click()}
            >
              <Camera size={15} /> {leyendoFoto ? "Leyendo foto... (puede tardar unos segundos)" : "Tomar/subir foto del recibo (beta, gratis)"}
            </button>
            {avisoFoto && <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 10, textAlign: "center" }}>{avisoFoto}</div>}
              </div></div>
              <div className="hw-sec"><div className="hw-sec-title"><Wallet size={14} /> Detalle del gasto</div><div className="hw-sec-body">
            <FieldRow label="Lugar donde se hizo el consumo *"><input className="hw-input" list="lista-lugares" value={concepto} onChange={(e) => { setConcepto(e.target.value); elegirLugar(e.target.value); }} placeholder="Ej: Ferretería, supermercado, estación de combustible" />
              <datalist id="lista-lugares">{lugaresGuardados.map((x) => <option key={x.nombre} value={x.nombre} />)}</datalist></FieldRow>
            {avisoLugar && <div style={{ fontSize: 12, color: "#9A5B00", background: "#FFF4DC", border: "1px solid #F0D79A", borderRadius: 8, padding: "7px 10px", margin: "-4px 0 10px" }}>{avisoLugar}</div>}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <FieldRow label="Categoría">
                <select className="hw-input" value={categoria} onChange={(e) => { setCategoria(e.target.value); setTipoGasto(esGastoPersonal({ categoria: e.target.value }) ? "personal" : "empresa"); }}>
                  {CATEGORIAS_GASTO.map((c) => <option key={c}>{c}</option>)}
                </select>
              </FieldRow>
              <FieldRow label="Fecha"><input className="hw-input" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></FieldRow>
            </div>
            <FieldRow label="Este gasto es de">
              <div style={{ padding: "10px 12px", borderRadius: 10, fontWeight: 700, fontSize: 14, textAlign: "center", ...(tipoGasto === "personal" ? { background: "#EFE6FA", color: "#6B3FA0", border: "1px solid #C9B2E8" } : { background: "var(--accent-soft)", color: "var(--accent)", border: "1px solid var(--accent)" }) }}>
                {tipoGasto === "personal" ? "Personal (de mi sueldo)" : "Empresa"}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 4 }}>Se escoge solo según la categoría.</div>
            </FieldRow>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <FieldRow label="RNC del lugar"><input className="hw-input" value={rncG} onChange={(e) => setRncG(e.target.value)} placeholder="Ej: 1-31-12345-6" /></FieldRow>
              <FieldRow label="Teléfono del lugar"><input className="hw-input" value={telG} onChange={(e) => setTelG(e.target.value)} placeholder="Ej: 809-000-0000" /></FieldRow>
            </div>
            <FieldRow label="Tipo de comprobante">
              <select className="hw-select" value={tipoCompG} onChange={(e) => setTipoCompG(e.target.value)}>
                <option value="">— Elegir —</option>
                {TIPOS_COMP_GASTO.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </FieldRow>
            {hayComprobante && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <FieldRow label={tipoCompG.includes("electrónica") ? "e-NCF" : "NCF"}><input className="hw-input hw-mono" value={ncfG} maxLength={13} placeholder={tipoCompG.includes("electrónica") ? "E310000000001" : "B0100000001"} onChange={(e) => setNcfG(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} /></FieldRow>
                <FieldRow label="Vencimiento del comprobante"><input className="hw-input" type="date" value={vencNcfG} onChange={(e) => setVencNcfG(e.target.value)} /></FieldRow>
              </div>
            )}
            <FieldRow label="Dirección del lugar"><input className="hw-input" value={direccionG} onChange={(e) => setDireccionG(e.target.value)} placeholder="Calle, sector, ciudad" /></FieldRow>
              </div></div>
              <div className="hw-sec"><div className="hw-sec-title"><Coins size={14} /> Monto y pago</div><div className="hw-sec-body">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <FieldRow label="Monto *"><input className="hw-input" type="number" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0.00" /></FieldRow>
              <FieldRow label="Método de pago">
                <select className="hw-input" value={metodo} onChange={(e) => setMetodo(e.target.value)}>
                  <option>Transferencia</option>
                  <option>Efectivo</option>
                  <option>Cheque</option>
                  <option>Tarjeta de crédito</option>
                  <option>Tarjeta de débito</option>
                </select>
              </FieldRow>
            </div>
            {metodo === "Tarjeta de crédito" && (
              <div style={{ fontSize: 12.5, color: "var(--muted)", margin: "2px 0 8px" }}>
                Este monto se cargará automáticamente a la tarjeta de crédito del negocio (sube lo que debes) al guardar.
              </div>
            )}
            {(metodo === "Transferencia" || metodo === "Tarjeta de débito") && (
              <div style={{ fontSize: 12.5, color: "var(--muted)", margin: "2px 0 8px" }}>
                Este monto se debitará automáticamente de tu cuenta bancaria predeterminada al guardar.
              </div>
            )}
            <FieldRow label="Nota (opcional)"><input className="hw-input" value={nota} onChange={(e) => setNota(e.target.value)} /></FieldRow>
              </div></div>
            <button className="hw-btn" style={{ width: "100%", justifyContent: "center", padding: "12px 15px", fontSize: 14 }} onClick={guardar}>Guardar gasto</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- NÓMINA: empleados, pagos con descuentos de ley, préstamos, recibo en PDF y regalía pascual ----------
const PERIODICIDADES = ["Semanal", "Quincenal", "Mensual"];
const PERIODOS_POR_ANIO = { Semanal: 52, Quincenal: 24, Mensual: 12 };
const MODALIDADES = ["Por hora", "Por día", "Semanal", "Quincenal", "Mensual"];
const CARGOS_SUGERIDOS = ["Técnico", "Ayudante de técnico", "Colaborador"];
// Pago por día por defecto según el cargo (se puede cambiar a mano en cada empleado)
function tarifaDiaDe(cargo) {
  const s = String(cargo || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  if (s.includes("ayudante")) return 1000;
  if (s.includes("colaborador")) return 1200;
  if (s.includes("tecnico")) return 1500;
  return 0;
}
const periodicidadDe = (m) => (m === "Por hora" || m === "Por día" ? "Semanal" : (m || "Quincenal"));
// Horas trabajadas entre una hora de entrada y una de salida ("HH:MM"), menos el descanso en minutos
function horasEntre(entrada, salida, descansoMin) {
  const m = (t) => { const [h, mi] = String(t || "").split(":"); return (parseInt(h, 10) || 0) * 60 + (parseInt(mi, 10) || 0); };
  if (!entrada || !salida) return 0;
  let dif = m(salida) - m(entrada);
  if (dif < 0) dif += 24 * 60;
  return Math.round(Math.max(dif - (Number(descansoMin) || 0), 0) / 60 * 100) / 100;
}
// Un día cuenta completo si se trabajaron 6 horas o más; si fueron menos, cuenta medio día.
const diasDeHoras = (h) => (h >= 6 ? 1 : h > 0 ? 0.5 : 0);
const minutosDe = (t) => { const [h, m] = String(t || "").split(":"); return (parseInt(h, 10) || 0) * 60 + (parseInt(m, 10) || 0); };
// Minutos de tardanza: cuánto después de la hora acordada llegó el empleado
const tardanzaMin = (real, acordada) => (real && acordada ? Math.max(0, minutosDe(real) - minutosDe(acordada)) : 0);
// Días que se pagan por un registro: proporcional al tiempo trabajado (horas ÷ jornada, máximo 1 día) o la regla de 6 horas
const diasDelRegistro = (horas, emp) => (emp && emp.pagoProporcional !== false ? Math.round(Math.min(1, horas / (Number(emp.jornadaHoras) > 0 ? Number(emp.jornadaHoras) : 8)) * 100) / 100 : diasDeHoras(horas));
// Un día extra (sábado, domingo, feriado) no entra en los días de la semana: se paga con un monto manual
// Las horas trabajadas después de esta hora se pagan como horas extra (135 %)
const HORA_CORTE_EXTRA = "18:00";
// Horas trabajadas después de la hora de corte (la salida puede pasar de medianoche)
function horasDespuesDe(entrada, salida, corte) {
  if (!entrada || !salida) return 0;
  const m = (t) => { const [h, mi] = String(t).split(":"); return (parseInt(h, 10) || 0) * 60 + (parseInt(mi, 10) || 0); };
  const ini = m(entrada); let fin = m(salida); if (fin <= ini) fin += 1440;
  const desde = Math.max(ini, m(corte));
  return fin > desde ? Math.round((fin - desde) / 60 * 100) / 100 : 0;
}
// Un registro puede ser: día normal, sábado (todas las horas dobles), o día extra / feriado (monto manual)
const esSabadoReg = (r) => !r.diaExtra && r.tipoDia === "sabado";
const horasExtraReg = (r) => (r.diaExtra || esSabadoReg(r) ? 0 : Math.min(Number(r.horas) || 0, horasDespuesDe(r.entrada, r.salida, HORA_CORTE_EXTRA)));
const horasDoblesReg = (r) => (esSabadoReg(r) ? Number(r.horas) || 0 : 0);
const horasOrdReg = (r) => (r.diaExtra || esSabadoReg(r) ? 0 : Math.round(((Number(r.horas) || 0) - horasExtraReg(r)) * 100) / 100);
const horasPagoRegistro = horasOrdReg;
const tipoDiaPorFecha = (f) => { const d = new Date((f || "") + "T12:00:00").getDay(); return d === 6 ? "sabado" : d === 0 ? "finde" : "normal"; };
const esFinDeSemana = (fechaISO) => { const d = new Date((fechaISO || "") + "T12:00:00").getDay(); return d === 0 || d === 6; };
const NOMBRE_DIA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const diasRegistro = (r) => (r.diasPago != null && r.diasPago !== "" ? Number(r.diasPago) : diasDeHoras(Number(r.horas) || 0));
const lunesDeLaSemana = (fechaISO) => {
  const d = new Date((fechaISO || new Date().toISOString().slice(0, 10)) + "T12:00:00");
  const dia = d.getDay() === 0 ? 7 : d.getDay();
  d.setDate(d.getDate() - (dia - 1));
  return d.toISOString().slice(0, 10);
};
const sumarDias = (fechaISO, dias) => { const d = new Date(fechaISO + "T12:00:00"); d.setDate(d.getDate() + dias); return d.toISOString().slice(0, 10); };
const HORAS_MES = 190.64; // 23.83 días × 8 horas (base legal del salario por hora)
const RECARGO_EXTRA = 1.35; // hora extra: se paga al 135 %
const RECARGO_DOBLE = 2;    // hora doble: se paga al 200 %
// Parámetros de ley (República Dominicana, 2026). Si cambian, se actualizan aquí.
const LEY_NOMINA = {
  afp: 0.0287, sfs: 0.0304,
  topeAfp: 464460, topeSfs: 232230,
  // [límite superior anual, tasa, cuota fija, exceso sobre]
  escalaIsr: [[416220, 0, 0, 0], [624329, 0.15, 0, 416220], [867123, 0.20, 31216, 624329], [Infinity, 0.25, 79776, 867123]],
};
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
function isrAnual(base) {
  for (const [lim, tasa, fija, exceso] of LEY_NOMINA.escalaIsr) {
    if (base <= lim) return tasa === 0 ? 0 : fija + (base - exceso) * tasa;
  }
  return 0;
}
// Calcula AFP, SFS e ISR de un pago a partir de lo que gana el empleado en el período.
function calcularLey(bruto, periodicidad) {
  const ppy = PERIODOS_POR_ANIO[periodicidad] || 12;
  const mensual = (Number(bruto) || 0) * ppy / 12;
  const afpM = Math.min(mensual, LEY_NOMINA.topeAfp) * LEY_NOMINA.afp;
  const sfsM = Math.min(mensual, LEY_NOMINA.topeSfs) * LEY_NOMINA.sfs;
  const anual = (mensual - afpM - sfsM) * 12;
  return { afp: r2(afpM * 12 / ppy), sfs: r2(sfsM * 12 / ppy), isr: r2(isrAnual(anual) / ppy) };
}
// Cálculo completo de un pago: ingresos, deducciones clasificadas y neto.
function calcularPago(d) {
  const n = (v) => Number(v) || 0;
  const hora = n(d.hora);
  const ordinario = d.ordinarioManual !== undefined && d.ordinarioManual !== "" ? r2(n(d.ordinarioManual)) : (d.modo === "dia" ? r2(n(d.dias) * n(d.tarifaDia)) : r2(n(d.hOrd) * hora));
  const pagoExtras = r2(n(d.hExt) * hora * RECARGO_EXTRA);
  const pagoDobles = r2(n(d.hDob) * hora * RECARGO_DOBLE);
  const bruto = r2(ordinario + pagoExtras + pagoDobles);
  const totalGanado = r2(bruto + n(d.bonos));
  const ley = d.ley || (d.aplicaLey === false ? { afp: 0, sfs: 0, isr: 0 } : calcularLey(totalGanado, d.periodicidad));
  const seguros = r2(n(ley.sfs) + n(ley.afp));
  const impuestos = r2(n(ley.isr) + n(d.otrosImp));
  const otrasDesc = r2(n(d.prestamo) + n(d.adelantos) + n(d.otros) + n(d.descAus));
  const totalDesc = r2(seguros + impuestos + otrasDesc);
  return { ordinario, pagoExtras, pagoDobles, bruto, totalGanado, ley, seguros, impuestos, otrasDesc, totalDesc, neto: r2(totalGanado - totalDesc) };
}
const fmtRD = (n) => "RD$ " + Number(n || 0).toLocaleString("es-DO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Recibo de pago en PDF dibujado directamente (texto), liviano y rápido.
function generarReciboNominaPDF(p, emp, negocio, registros = []) {
  const pdf = new jsPDF({ unit: "mm", format: "letter" });
  const W = 215.9, M = 18;
  const num = (v) => Number(v) || 0;
  let y = 20;
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(15); pdf.setTextColor(16, 24, 39);
  pdf.text(String(negocio?.nombre || ""), M, y);
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(90, 96, 108);
  y += 5; if (negocio?.direccion) { pdf.text(String(negocio.direccion), M, y); y += 4.5; }
  if (negocio?.telefono) { pdf.text("Tel: " + negocio.telefono, M, y); y += 4.5; }
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(14); pdf.setTextColor(224, 121, 28);
  pdf.text("RECIBO DE PAGO DE NÓMINA", W - M, 20, { align: "right" });
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(90, 96, 108);
  pdf.text("Fecha de pago: " + fmtFecha(p.fecha), W - M, 26, { align: "right" });
  y = Math.max(y, 32) + 2;
  pdf.setDrawColor(16, 24, 39); pdf.setLineWidth(0.6); pdf.line(M, y, W - M, y); y += 7;

  pdf.setTextColor(16, 24, 39); pdf.setFontSize(10);
  const dato = (et, val, x, yy) => { pdf.setFont("helvetica", "bold"); pdf.text(et, x, yy); pdf.setFont("helvetica", "normal"); pdf.text(String(val || "-"), x + 27, yy); };
  dato("Cód. Emp.:", emp?.codigo, M, y); dato("Cédula:", emp?.cedula, 112, y); y += 6;
  dato("Empleado:", p.empleadoNombre, M, y); dato("Departamento:", emp?.departamento, 112, y); y += 6;
  dato("Cargo:", emp?.cargo, M, y); dato("Período:", fmtTexto(p.periodo), 112, y); y += 6;
  dato("Método de pago:", p.metodo, M, y); dato("Modalidad:", p.modalidad || emp?.periodicidad, 112, y); y += 8;

  const fila = (txt, val, neg, bold, sub) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal"); pdf.setFontSize(10); pdf.setTextColor(16, 24, 39);
    pdf.text(txt, M + (sub ? 8 : 3), y); pdf.text((neg ? "- " : "") + fmtRD(val), W - M - 3, y, { align: "right" }); y += 5.8;
  };
  const cab = (txt) => {
    pdf.setFillColor(238, 240, 244); pdf.rect(M, y - 4.6, W - 2 * M, 6.4, "F");
    pdf.setFont("helvetica", "bold"); pdf.setFontSize(9.5); pdf.setTextColor(16, 24, 39); pdf.text(txt, M + 3, y); y += 6.6;
  };
  const sep = () => { pdf.setDrawColor(190, 194, 202); pdf.setLineWidth(0.3); pdf.line(M, y - 3.2, W - M, y - 3.2); };
  const sub = (txt) => { pdf.setFont("helvetica", "bold"); pdf.setFontSize(9); pdf.setTextColor(90, 96, 108); pdf.text(txt, M + 3, y); y += 5.4; };

  const horasTxt = emp?.ocultarHorasRecibo ? "" : p.modalidad === "Por día" && num(p.dias) ? ` (${num(p.dias)} días × ${fmtRD(p.tarifaDia)})`
    : p.modalidad === "Por hora" && num(p.horasOrdinarias) ? ` (${num(p.horasOrdinarias)} h × ${fmtRD(p.salarioHora)})`
    : num(p.horasOrdinarias) ? ` (${num(p.horasOrdinarias)} h)` : "";
  const ordinario = num(p.salarioOrdinario) || num(p.sueldoBase);
  cab("INGRESOS");
  fila("Salario ordinario" + horasTxt, ordinario);
  if (num(p.pagoExtras)) fila(`Horas extras (${num(p.horasExtras)} h al 135 %)`, p.pagoExtras);
  if (num(p.pagoDobles)) fila(`Horas dobles (${num(p.horasDobles)} h al 200 %)`, p.pagoDobles);
  const bruto = ordinario + num(p.pagoExtras) + num(p.pagoDobles);
  sep(); fila("Sueldo bruto", bruto, false, true);
  {
    // El pago de los días extra (sábado, domingo, feriado) se detalla aparte de los bonos
    const extrasReg = registros.filter((r) => r.diaExtra);
    const esSab = (r) => new Date(r.fecha + "T12:00:00").getDay() === 6;
    let pend = num(p.bonos);
    const sab = extrasReg.filter((r) => esSab(r) && r.tipoDia !== "feriado");
    const fer = extrasReg.filter((r) => r.tipoDia === "feriado");
    const otros = extrasReg.filter((r) => !esSab(r) && r.tipoDia !== "feriado");
    const linea = (arr, txt) => {
      const monto = Math.min(arr.reduce((t, r) => t + num(r.montoExtra), 0), pend);
      if (monto > 0.004) { fila(txt, monto); pend = r2(pend - monto); }
    };
    linea(sab, `Pago de horas dobles del sábado${sab.length ? " (" + sab.map((r) => fmtFecha(r.fecha)).join(", ") + ")" : ""}`);
    linea(fer, "Pago de feriado trabajado");
    linea(otros, "Pago de día extra (domingo)");
    if (pend > 0.004) fila(String(p.fecha || "").slice(5, 7) === "12" ? "Doble sueldo / regalía diciembre" : "Bonos / comisiones", pend);
  }
  const totalGanado = num(p.totalGanado) || (num(p.sueldoBase) + num(p.adicionales));
  sep(); fila("Total ganado", totalGanado, false, true); y += 2;

  cab("DEDUCCIONES");
  let hay = false;
  if (num(p.sfs) || num(p.afp)) {
    sub("Seguros");
    if (num(p.sfs)) fila("Seguro de salud ARS / SFS (3.04 %)", p.sfs, true, false, true);
    if (num(p.afp)) fila("Seguro de pensión AFP (2.87 %)", p.afp, true, false, true);
    hay = true;
  }
  if (num(p.isr) || num(p.otrosImpuestos)) {
    sub("Impuestos");
    if (num(p.isr)) fila("ISR (impuesto sobre la renta)", p.isr, true, false, true);
    if (num(p.otrosImpuestos)) fila("Otros impuestos", p.otrosImpuestos, true, false, true);
    hay = true;
  }
  if (num(p.prestamo) || num(p.adelantos) || num(p.otrosDescuentos) || num(p.descAusencias)) {
    sub("Otros descuentos");
    if (num(p.descAusencias)) fila(`Ausencias sin pago (${num(p.diasAusencia)} día${num(p.diasAusencia) === 1 ? "" : "s"})`, p.descAusencias, true, false, true);
    if (num(p.prestamo)) fila("Préstamo", p.prestamo, true, false, true);
    if (num(p.adelantos)) fila("Adelantos", p.adelantos, true, false, true);
    if (num(p.otrosDescuentos)) fila("Otros descuentos", p.otrosDescuentos, true, false, true);
    hay = true;
  }
  if (!hay) fila("Sin descuentos", 0);
  sep(); fila("Total deducciones", p.descuentos, true, true); y += 3;

  pdf.setFillColor(253, 241, 230); pdf.setDrawColor(224, 121, 28); pdf.setLineWidth(0.6);
  pdf.roundedRect(M, y - 5.5, W - 2 * M, 11, 2, 2, "FD");
  pdf.setFont("helvetica", "bold"); pdf.setFontSize(12.5); pdf.setTextColor(16, 24, 39);
  pdf.text("NETO GANADO", M + 4, y + 1.5); pdf.text(fmtRD(p.neto), W - M - 4, y + 1.5, { align: "right" });
  y += 13;
  if (num(p.prestamo) && emp && num(emp.prestamoSaldo) >= 0) {
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(90, 96, 108);
    pdf.text("Saldo pendiente del préstamo: " + fmtRD(emp.prestamoSaldo), M, y); y += 6;
  }
  if (p.nota) { pdf.setFont("helvetica", "normal"); pdf.setFontSize(9); pdf.setTextColor(90, 96, 108); pdf.text("Nota: " + p.nota, M, y, { maxWidth: W - 2 * M }); y += 7; }
  // Detalle de las horas trabajadas, día por día
  if (registros.length) {
    const lista = [...registros].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    if (y > 200) { pdf.addPage(); y = 22; }
    cab("DETALLE DE HORAS TRABAJADAS");
    const cx = { fecha: M + 3, ent: M + 38, sal: M + 58, hor: M + 84, con: M + 90 };
    pdf.setFont("helvetica", "bold"); pdf.setFontSize(7.5); pdf.setTextColor(90, 96, 108);
    pdf.text("Fecha", cx.fecha, y); pdf.text("Entrada", cx.ent, y); pdf.text("Salida", cx.sal, y); pdf.text("Horas", cx.hor, y, { align: "right" }); pdf.text("Concepto", cx.con, y);
    y += 5;
    let tOrd = 0, tExt = 0, tDob = 0, tDia = 0;
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(7.5); pdf.setTextColor(16, 24, 39);
    lista.forEach((r) => {
      if (y > 262) { pdf.addPage(); y = 22; }
      const d = new Date(r.fecha + "T12:00:00");
      const dia = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"][d.getDay()];
      let concepto;
      const esSab = d.getDay() === 6;
      if (r.diaExtra) { concepto = `${r.tipoDia === "feriado" ? "Feriado trabajado" : esSab ? "Sábado: pago de horas dobles" : "Domingo / día extra"}: ${fmtRD(r.montoExtra)}`; tDia += num(r.horas); }
      else if (!["Por hora", "Por día"].includes(p.modalidad)) { concepto = "Incluido en el sueldo"; tOrd += num(r.horas); }
      else if (esSabadoReg(r)) { concepto = "Sábado: horas dobles (200 %)"; tDob += num(r.horas); }
      else {
        const ex = horasExtraReg(r), ord = horasOrdReg(r);
        tOrd += ord; tExt += ex;
        concepto = ex > 0 ? `${ord} h ordinarias + ${ex} h extra (después de 6:00 PM)` : "Horas ordinarias";
      }
      pdf.text(`${dia} ${fmtFecha(r.fecha)}`, cx.fecha, y); pdf.text(fmtHora12(r.entrada), cx.ent, y); pdf.text(fmtHora12(r.salida), cx.sal, y);
      pdf.text(String(num(r.horas)), cx.hor, y, { align: "right" });
      const lineas = pdf.splitTextToSize(concepto, W - M - cx.con - 2);
      pdf.text(lineas, cx.con, y);
      y += Math.max(5.5, lineas.length * 3.6 + 2);
    });
    pdf.setDrawColor(190, 194, 202); pdf.setLineWidth(0.3); pdf.line(M, y - 2.5, W - M, y - 2.5);
    pdf.setFont("helvetica", "bold"); pdf.setFontSize(7.5);
    pdf.text(`Total: ${r2(tOrd)} h ordinarias · ${r2(tExt)} h extra (135 %) · ${r2(tDob)} h dobles (200 %)${tDia > 0 ? ` · ${r2(tDia)} h en día extra` : ""}`, M + 3, y + 1.5);
    y += 8;
  }
  y = Math.max(y + 16, 236);
  if (y > 255) { pdf.addPage(); y = 40; }
  pdf.setDrawColor(16, 24, 39); pdf.setLineWidth(0.3);
  pdf.line(M + 5, y, M + 70, y); pdf.line(W - M - 70, y, W - M - 5, y);
  pdf.setFont("helvetica", "normal"); pdf.setFontSize(9.5); pdf.setTextColor(16, 24, 39);
  pdf.text("Firma del empleado", M + 37.5, y + 5, { align: "center" });
  pdf.text("Por la empresa", W - M - 37.5, y + 5, { align: "center" });
  pdf.setFontSize(8); pdf.setTextColor(140, 146, 156);
  pdf.text("Recibo generado por " + (negocio?.nombre || ""), W / 2, Math.max(270, y + 14), { align: "center" });
  return pdf;
}

// Reduce una foto (de la cámara o de la galería) para guardarla liviana en la base de datos
function comprimirImagen(archivo, maxLado = 1400, calidad = 0.72) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onerror = () => reject(new Error("No se pudo leer la foto."));
    lector.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("No se pudo abrir la foto. Pruebe con una foto en formato JPG o PNG."));
      img.onload = () => {
        const escala = Math.min(1, maxLado / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * escala); c.height = Math.round(img.height * escala);
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", calidad));
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(archivo);
  });
}

const TIPOS_AUSENCIA = ["Enfermedad", "Permiso", "Vacaciones", "Falta sin aviso", "Otro"];
// Regla por defecto: la enfermedad se paga solo si entrega certificado médico; las vacaciones se pagan; lo demás no.
const seCobraAusencia = (tipo, certificado) => (tipo === "Enfermedad" ? !!certificado : tipo === "Vacaciones");
// Fechas del período de pago actual según la modalidad (semana, quincena o mes)
function rangoDelPeriodo(modalidad, fechaISO) {
  const d = new Date(fechaISO + "T12:00:00");
  const y = d.getFullYear(), m = d.getMonth();
  const f = (dia) => new Date(y, m, dia, 12).toISOString().slice(0, 10);
  const finMes = new Date(y, m + 1, 0).getDate();
  if (modalidad === "Semanal") { const l = lunesDeLaSemana(fechaISO); return { desde: l, hasta: sumarDias(l, 6) }; }
  if (modalidad === "Quincenal") return d.getDate() <= 15 ? { desde: f(1), hasta: f(15) } : { desde: f(16), hasta: f(finMes) };
  return { desde: f(1), hasta: f(finMes) };
}

// Pequeño bloque de resumen con etiqueta/valor para los formularios
function FilaResumen({ etiqueta, valor, negativo, fuerte, sangria }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "2px 0", fontWeight: fuerte ? 700 : 400, paddingLeft: sangria ? 14 : 0 }}>
      <span>{etiqueta}</span><span>{negativo && Number(valor) ? "- " : ""}{money(valor)}</span>
    </div>
  );
}

// ---------- EXPEDIENTE DEL EMPLEADO: fecha de ingreso, exámenes médicos y contrato de trabajo ----------
function cargarMammoth() {
  return new Promise((resolve, reject) => {
    if (window.mammoth) { resolve(window.mammoth); return; }
    const sc = document.createElement("script");
    sc.src = "https://cdn.jsdelivr.net/npm/mammoth@1.13.1/mammoth.browser.min.js";
    sc.onload = () => resolve(window.mammoth);
    sc.onerror = () => reject(new Error("No se pudo cargar el lector de Word. Revisa tu internet."));
    document.head.appendChild(sc);
  });
}
function leerArchivoDataUrl(archivo) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(new Error("No se pudo leer el archivo."));
    r.onload = () => resolve(r.result);
    r.readAsDataURL(archivo);
  });
}
function descargarDataUrl(dataUrl, nombre) {
  const a = document.createElement("a");
  a.href = dataUrl; a.download = nombre || "archivo"; document.body.appendChild(a); a.click(); a.remove();
}
function antiguedadTexto(fechaISO) {
  if (!fechaISO) return "";
  const ini = new Date(fechaISO + "T12:00:00"), hoyD = new Date();
  let meses = (hoyD.getFullYear() - ini.getFullYear()) * 12 + (hoyD.getMonth() - ini.getMonth());
  if (hoyD.getDate() < ini.getDate()) meses -= 1;
  if (meses < 0) return "";
  const a = Math.floor(meses / 12), m = meses % 12;
  const partes = [];
  if (a) partes.push(a + (a === 1 ? " año" : " años"));
  if (m) partes.push(m + (m === 1 ? " mes" : " meses"));
  return partes.length ? partes.join(" y ") : "menos de un mes";
}
const RESULTADOS_EXAMEN = ["Apto", "Apto con restricciones", "No apto", "Pendiente"];
const TIPOS_EXAMEN = ["Examen médico de ingreso", "Examen médico periódico", "Análisis de laboratorio", "Examen físico", "Prueba de drogas", "Otro"];

function ExpedienteEmpleado({ emp, setEmpleados, onClose }) {
  const hoyISO = new Date().toISOString().slice(0, 10);
  const [ingreso, setIngreso] = useState(emp.fechaIngreso || "");
  const [examenes, setExamenes] = useState([]);
  const [contrato, setContrato] = useState({ texto: "", archivo: "", archivoNombre: "" });
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");
  const [fx, setFx] = useState(null);
  const [guardandoC, setGuardandoC] = useState(false);
  const [msgC, setMsgC] = useState("");

  async function cargar() {
    setCargando(true);
    const [a, b] = await Promise.all([
      supabase.from("examenes_medicos").select("*").eq("empleado_id", emp.id).order("fecha", { ascending: false }),
      supabase.from("contratos_empleados").select("*").eq("empleado_id", emp.id).maybeSingle(),
    ]);
    setCargando(false);
    if (a.error || b.error) { setErrorCarga("No se pudo leer el expediente. ¿Ya ejecutaste el SQL crear-expediente-empleado.sql en Supabase? (" + (a.error || b.error).message + ")"); return; }
    setErrorCarga("");
    setExamenes(a.data || []);
    if (b.data) setContrato({ texto: b.data.texto || "", archivo: b.data.archivo || "", archivoNombre: b.data.archivo_nombre || "" });
  }
  useEffect(() => { cargar(); }, []); // eslint-disable-line

  function guardarIngreso() {
    if (!ingreso) { alert("Elige la fecha de ingreso."); return; }
    setEmpleados((prev) => prev.map((e) => (e.id === emp.id ? { ...e, fechaIngreso: ingreso } : e)));
    alert("Fecha de ingreso guardada.");
  }

  function nuevoExamen() { setFx({ id: null, fecha: hoyISO, tipo: TIPOS_EXAMEN[0], centro: "", resultado: "Apto", proxima: "", nota: "", archivo: "", archivoNombre: "" }); }
  function editarExamen(x) { setFx({ id: x.id, fecha: x.fecha || hoyISO, tipo: x.tipo || "", centro: x.centro || "", resultado: x.resultado || "Pendiente", proxima: x.proxima_fecha || "", nota: x.nota || "", archivo: x.archivo || "", archivoNombre: x.archivo_nombre || "" }); }
  async function subirArchivoExamen(ev) {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!f) return;
    try {
      if (f.type.startsWith("image/")) { setFx((p) => ({ ...p, archivo: "", archivoNombre: "" })); const d = await comprimirImagen(f); setFx((p) => ({ ...p, archivo: d, archivoNombre: f.name })); }
      else {
        if (f.size > 3 * 1024 * 1024) { alert("El archivo pesa más de 3 MB. Sube una foto del resultado o un PDF más liviano."); return; }
        const d = await leerArchivoDataUrl(f); setFx((p) => ({ ...p, archivo: d, archivoNombre: f.name }));
      }
    } catch (err) { alert(err.message || "No se pudo cargar el archivo."); }
  }
  async function guardarExamen() {
    if (!fx.fecha) { alert("Escribe la fecha del examen."); return; }
    const fila = { id: fx.id || uid(), empleado_id: emp.id, fecha: fx.fecha, tipo: fx.tipo.trim(), centro: fx.centro.trim(), resultado: fx.resultado, proxima_fecha: fx.proxima || null, nota: fx.nota.trim(), archivo: fx.archivo || "", archivo_nombre: fx.archivoNombre || "" };
    const { error } = await supabase.from("examenes_medicos").upsert(fila);
    if (error) { alert("No se pudo guardar el examen: " + error.message); return; }
    setFx(null); cargar();
  }
  async function eliminarExamen(x) {
    if (!window.confirm("¿Eliminar este examen médico?")) return;
    const { error } = await supabase.from("examenes_medicos").delete().eq("id", x.id);
    if (error) { alert("No se pudo eliminar: " + error.message); return; }
    cargar();
  }

  async function subirContrato(ev) {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!f) return;
    if (f.size > 4 * 1024 * 1024) { alert("El archivo pesa más de 4 MB. Usa uno más liviano."); return; }
    try {
      const data = await leerArchivoDataUrl(f);
      let texto = contrato.texto;
      if (/\.docx$/i.test(f.name)) {
        const m = await cargarMammoth();
        const res = await m.extractRawText({ arrayBuffer: await f.arrayBuffer() });
        const nuevo = (res.value || "").trim();
        if (nuevo) {
          if (!contrato.texto.trim() || window.confirm("Ya hay un texto escrito. ¿Reemplazarlo con el texto de este archivo de Word?")) texto = nuevo;
        }
      } else if (/\.doc$/i.test(f.name)) {
        alert("Este archivo es de Word antiguo (.doc): se archiva, pero no se puede leer el texto. Guárdalo como .docx en Word para poder editarlo aquí.");
      }
      setContrato({ texto, archivo: data, archivoNombre: f.name });
      setMsgC("Archivo cargado. Presiona Guardar contrato para archivarlo.");
    } catch (err) { alert(err.message || "No se pudo cargar el archivo."); }
  }
  async function guardarContrato() {
    setGuardandoC(true);
    const { error } = await supabase.from("contratos_empleados").upsert({ empleado_id: emp.id, texto: contrato.texto, archivo: contrato.archivo || "", archivo_nombre: contrato.archivoNombre || "", actualizado: new Date().toISOString() });
    setGuardandoC(false);
    if (error) { alert("No se pudo guardar el contrato: " + error.message); return; }
    setMsgC("Contrato guardado.");
  }
  function imprimirContrato() {
    const esc = (t) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const w = window.open("", "_blank");
    if (!w) { alert("El navegador bloqueó la ventana. Permite las ventanas emergentes e inténtalo de nuevo."); return; }
    w.document.write("<html><head><title>Contrato - " + esc(emp.nombre) + "</title><style>body{font-family:Arial,sans-serif;padding:40px 56px;line-height:1.55;font-size:13.5px;white-space:pre-wrap;color:#111}</style></head><body>" + esc(contrato.texto) + "</body></html>");
    w.document.close(); w.focus(); w.print();
  }

  const caja = { border: "1px solid var(--line, #E4E7EC)", borderRadius: 12, padding: 14, marginBottom: 14, background: "#fff" };
  const titulo = { fontWeight: 700, fontSize: 14.5, marginBottom: 10 };
  const colorRes = (r) => (r === "Apto" ? "#1B7846" : r === "No apto" ? "#C0392B" : r === "Pendiente" ? "#9A5B00" : "#6B3FA0");

  return (
    <div className="hw-modal-overlay" onClick={onClose}>
      <div className="hw-modal pro" style={{ width: "min(980px, 96vw)", maxHeight: "94vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
        <div className="hw-modal-head"><div className="hw-modal-title">Expediente · {emp.nombre}</div><button className="hw-close" onClick={onClose}><X size={18} /></button></div>
        <div className="hw-pro-body">
          {errorCarga && <div style={{ ...caja, borderColor: "#E0A526", background: "#FFF7E0", fontSize: 13 }}>{errorCarga}</div>}

          <div style={caja}>
            <div style={titulo}>Fecha de ingreso</div>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <input className="hw-input" type="date" style={{ width: "auto" }} value={ingreso} onChange={(e) => setIngreso(e.target.value)} />
              <button className="hw-btn small" onClick={guardarIngreso}>Guardar fecha</button>
              {ingreso && <span style={{ fontSize: 13, color: "var(--muted)" }}>Ingresó el {fmtFecha(ingreso)}{antiguedadTexto(ingreso) ? " · lleva " + antiguedadTexto(ingreso) : ""}</span>}
            </div>
          </div>

          <div style={caja}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <div style={{ ...titulo, marginBottom: 0 }}>Exámenes médicos</div>
              <button className="hw-btn small" onClick={nuevoExamen}><Plus size={13} /> Agregar examen</button>
            </div>
            {cargando && <div style={{ color: "var(--muted)", fontSize: 13 }}>Cargando...</div>}
            {!cargando && examenes.length === 0 && !errorCarga && <div style={{ color: "var(--muted)", fontSize: 13 }}>Todavía no hay exámenes registrados.</div>}
            {examenes.map((x) => (
              <div key={x.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "9px 0", borderTop: "1px solid var(--line, #E4E7EC)", fontSize: 13.5 }}>
                <div>
                  <div><b>{fmtFecha(x.fecha)}</b> · {x.tipo || "Examen"} {x.centro ? "· " + x.centro : ""}</div>
                  <div style={{ marginTop: 3 }}>
                    <span style={{ fontWeight: 700, color: colorRes(x.resultado) }}>{x.resultado}</span>
                    {x.proxima_fecha && <span style={{ color: x.proxima_fecha < hoyISO ? "#C0392B" : "var(--muted)" }}> · próximo examen: {fmtFecha(x.proxima_fecha)}{x.proxima_fecha < hoyISO ? " (vencido)" : ""}</span>}
                  </div>
                  {x.nota && <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 2 }}>{x.nota}</div>}
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  {x.archivo && <button className="hw-btn ghost small" onClick={() => descargarDataUrl(x.archivo, x.archivo_nombre)}><Download size={13} /> Resultado</button>}
                  <button className="hw-btn ghost small" onClick={() => editarExamen(x)}><Edit2 size={13} /></button>
                  <button className="hw-btn ghost small" onClick={() => eliminarExamen(x)}><X size={13} /></button>
                </div>
              </div>
            ))}
            {fx && (
              <div style={{ marginTop: 12, padding: 12, borderRadius: 10, background: "#F5F7FA", border: "1px solid var(--line, #E4E7EC)" }}>
                <div style={{ fontWeight: 700, marginBottom: 8 }}>{fx.id ? "Editar examen" : "Nuevo examen"}</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 10 }}>
                  <FieldRow label="Fecha del examen *"><input className="hw-input" type="date" value={fx.fecha} onChange={(e) => setFx({ ...fx, fecha: e.target.value })} /></FieldRow>
                  <FieldRow label="Tipo de examen"><input className="hw-input" list="tipos-examen" value={fx.tipo} onChange={(e) => setFx({ ...fx, tipo: e.target.value })} /><datalist id="tipos-examen">{TIPOS_EXAMEN.map((t) => <option key={t} value={t} />)}</datalist></FieldRow>
                  <FieldRow label="Clínica o laboratorio"><input className="hw-input" value={fx.centro} onChange={(e) => setFx({ ...fx, centro: e.target.value })} /></FieldRow>
                  <FieldRow label="Resultado"><select className="hw-input" value={fx.resultado} onChange={(e) => setFx({ ...fx, resultado: e.target.value })}>{RESULTADOS_EXAMEN.map((r) => <option key={r}>{r}</option>)}</select></FieldRow>
                  <FieldRow label="Fecha del próximo examen"><input className="hw-input" type="date" value={fx.proxima} onChange={(e) => setFx({ ...fx, proxima: e.target.value })} /></FieldRow>
                </div>
                <FieldRow label="Nota (opcional)"><input className="hw-input" value={fx.nota} onChange={(e) => setFx({ ...fx, nota: e.target.value })} /></FieldRow>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", margin: "4px 0 10px" }}>
                  <label className="hw-btn ghost small" style={{ cursor: "pointer" }}><Camera size={13} /> {fx.archivo ? "Cambiar resultado" : "Adjuntar resultado (foto o PDF)"}<input type="file" accept="image/*,application/pdf" style={{ display: "none" }} onChange={subirArchivoExamen} /></label>
                  {fx.archivo && <span style={{ fontSize: 12.5 }}>{fx.archivoNombre || "archivo"} <button className="hw-btn ghost small" onClick={() => setFx({ ...fx, archivo: "", archivoNombre: "" })}>Quitar</button></span>}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="hw-btn small" onClick={guardarExamen}>Guardar examen</button>
                  <button className="hw-btn ghost small" onClick={() => setFx(null)}>Cancelar</button>
                </div>
              </div>
            )}
          </div>

          <div style={caja}>
            <div style={titulo}>Contrato de trabajo</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
              <label className="hw-btn small" style={{ cursor: "pointer" }}><FileText size={13} /> Cargar desde Word (.docx)<input type="file" accept=".docx,.doc,.pdf" style={{ display: "none" }} onChange={subirContrato} /></label>
              {contrato.archivo && <button className="hw-btn ghost small" onClick={() => descargarDataUrl(contrato.archivo, contrato.archivoNombre)}><Download size={13} /> Descargar archivo original ({contrato.archivoNombre || "contrato"})</button>}
              {contrato.texto.trim() && <button className="hw-btn ghost small" onClick={imprimirContrato}><Printer size={13} /> Imprimir o guardar en PDF</button>}
            </div>
            <textarea className="hw-input" style={{ width: "100%", minHeight: 280, fontFamily: "inherit", lineHeight: 1.5 }} data-sin-mayuscula value={contrato.texto} onChange={(e) => { setContrato({ ...contrato, texto: e.target.value }); setMsgC(""); }} placeholder="Escribe o pega aquí el contrato de trabajo, o cárgalo desde un archivo de Word." />
            <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
              <button className="hw-btn small" disabled={guardandoC} onClick={guardarContrato}>{guardandoC ? "Guardando..." : "Guardar contrato"}</button>
              {msgC && <span style={{ fontSize: 13, color: "var(--muted)" }}>{msgC}</span>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SeccionNomina({ titulo, children }) {
  return (
    <div className="hw-sec">
      <div className="hw-sec-title">{titulo}</div>
      <div className="hw-sec-body">{children}</div>
    </div>
  );
}

function Nomina({ empleados, setEmpleados, pagosNomina, setPagosNomina, registroHoras = [], setRegistroHoras, recargarHoras, ausencias = [], setAusencias, negocio, cuentasBancarias = [], movimientosBancarios = [], setMovimientosBancarios }) {
  const hoy = new Date().toISOString().slice(0, 10);
  const n = (v) => Number(v) || 0;
  const [vista, setVista] = useState("pagos");
  // Trae las horas que los empleados ponchan desde su celular
  useEffect(() => { if (recargarHoras) recargarHoras(); }, [vista]);
  const [filtroMes, setFiltroMes] = useState("todos");
  const [anioRegalia, setAnioRegalia] = useState(String(new Date().getFullYear()));
  // ----- Empleado -----
  const [openEmp, setOpenEmp] = useState(false);
  const [editEmpId, setEditEmpId] = useState(null);
  const [eCodigo, setECodigo] = useState("");
  const [eNombre, setENombre] = useState("");
  const [eCedula, setECedula] = useState("");
  const [eDepto, setEDepto] = useState("");
  const [eCargo, setECargo] = useState("");
  const [eTelefono, setETelefono] = useState("");
  const [eIngreso, setEIngreso] = useState(hoy);
  const [eModalidad, setEModalidad] = useState("Quincenal");
  const ePeriodicidad = periodicidadDe(eModalidad);
  const [ePagoDia, setEPagoDia] = useState("");
  const [eMensual, setEMensual] = useState("");
  const [eHora, setEHora] = useState("");
  const [eHOrd, setEHOrd] = useState("");
  const [eHExt, setEHExt] = useState("");
  const [eHDob, setEHDob] = useState("");
  const [eLey, setELey] = useState(true);
  const [eOcultarHoras, setEOcultarHoras] = useState(false);
  const [eFotoPerfil, setEFotoPerfil] = useState("");
  const [eRefNombre, setERefNombre] = useState("");
  const [eRefTel, setERefTel] = useState("");
  const [eUrgNombre, setEUrgNombre] = useState("");
  const [eUrgTel, setEUrgTel] = useState("");
  const [expEmp, setExpEmp] = useState(null);
  const [eOtrosImp, setEOtrosImp] = useState("");
  const [eHoraAcordada, setEHoraAcordada] = useState("08:30");
  const [eJornada, setEJornada] = useState("8");
  const [eProporcional, setEProporcional] = useState(true);
  const [eFotoFrente, setEFotoFrente] = useState("");
  const [eFotoReverso, setEFotoReverso] = useState("");
  const [verCedula, setVerCedula] = useState(null);
  const [ePrestamo, setEPrestamo] = useState(false);
  const [ePrestMonto, setEPrestMonto] = useState("");
  const [ePrestCuota, setEPrestCuota] = useState("");
  const [ePrestSaldo, setEPrestSaldo] = useState("");
  // ----- Pago -----
  const [openPago, setOpenPago] = useState(false);
  const [editPagoId, setEditPagoId] = useState(null);
  const [pEmpleadoId, setPEmpleadoId] = useState("");
  const [pModalidad, setPModalidad] = useState("Quincenal");
  const [pDias, setPDias] = useState("");
  const [pTarifaDia, setPTarifaDia] = useState("");
  const [pDesde, setPDesde] = useState("");
  const [pHasta, setPHasta] = useState("");
  const [pPeriodo, setPPeriodo] = useState("");
  const [pFecha, setPFecha] = useState(hoy);
  const [pHora, setPHora] = useState("");
  const [pHOrd, setPHOrd] = useState("");
  const [pHExt, setPHExt] = useState("");
  const [pHDob, setPHDob] = useState("");
  const [pManual, setPManual] = useState("");     // monto fijo (regalía): reemplaza horas × salario por hora
  const [pEsMonto, setPEsMonto] = useState(false);
  const [pBonos, setPBonos] = useState("");
  const [pAuto, setPAuto] = useState(true);
  const [pAfp, setPAfp] = useState("");
  const [pSfs, setPSfs] = useState("");
  const [pIsr, setPIsr] = useState("");
  const [pOtrosImp, setPOtrosImp] = useState("");
  const [pPrestamo, setPPrestamo] = useState("");
  const [pAdelantos, setPAdelantos] = useState("");
  const [pOtros, setPOtros] = useState("");
  const [pMetodo, setPMetodo] = useState("Efectivo");
  const [pNota, setPNota] = useState("");
  const [recibo, setRecibo] = useState(null);
  // ----- Registro de horas (entrada / salida) -----
  const lunesActual = lunesDeLaSemana(hoy);
  const [hDesde, setHDesde] = useState(lunesActual);
  const [hHasta, setHHasta] = useState(sumarDias(lunesActual, 6));
  const [hFiltroEmp, setHFiltroEmp] = useState("todos");
  const [editHoraId, setEditHoraId] = useState(null);
  const [rEmpleadoId, setREmpleadoId] = useState("");
  const [rFecha, setRFecha] = useState(hoy);
  const [rEntrada, setREntrada] = useState("08:00");
  const [rSalida, setRSalida] = useState("17:00");
  const [rDescanso, setRDescanso] = useState("0");
  const [rNota, setRNota] = useState("");
  const [rTipoDia, setRTipoDia] = useState(tipoDiaPorFecha(hoy));
  const rDiaExtra = rTipoDia === "finde" || rTipoDia === "feriado";
  const rTipoExtra = rTipoDia;
  const [repTipo, setRepTipo] = useState("Semanal");
  const [repRef, setRepRef] = useState(hoy);
  const [repEmp, setRepEmp] = useState("todos");
  const [rMontoExtra, setRMontoExtra] = useState("");
  // ----- Ausencias -----
  const [editAusId, setEditAusId] = useState(null);
  const [aEmpleadoId, setAEmpleadoId] = useState("");
  const [aFecha, setAFecha] = useState(hoy);
  const [aTipo, setATipo] = useState("Enfermedad");
  const [aSePaga, setASePaga] = useState(false);
  const [aManual, setAManual] = useState(false);
  const [aCert, setACert] = useState("");
  const [aNota, setANota] = useState("");
  const [verCert, setVerCert] = useState(null);
  const [pDescAus, setPDescAus] = useState("");
  const [pDiasAus, setPDiasAus] = useState("");

  // ----- Cálculo en vivo: formulario de empleado -----
  const eEsHora = eModalidad === "Por hora";
  const eEsDia = eModalidad === "Por día";
  const ppyE = PERIODOS_POR_ANIO[ePeriodicidad] || 12;
  // El monto que se escribe es el de cada período de pago (semana, quincena o mes)
  const mensualE = n(eMensual) * ppyE / 12;
  const horaAutoE = eEsHora ? n(ePagoDia) / 8 : mensualE / HORAS_MES;
  const horaE = eHora !== "" ? n(eHora) : horaAutoE;
  const hOrdAutoE = r2(HORAS_MES * 12 / ppyE);
  const hOrdE = eEsHora ? 44 : (eHOrd !== "" ? n(eHOrd) : hOrdAutoE);
  const cuotaE = ePrestamo ? Math.min(n(ePrestCuota), ePrestSaldo !== "" ? n(ePrestSaldo) : n(ePrestMonto)) : 0;
  const calcE = calcularPago({ modo: eEsDia ? "dia" : "horas", dias: 6, tarifaDia: n(ePagoDia), hora: horaE, hOrd: hOrdE, hExt: eHExt, hDob: eHDob, periodicidad: ePeriodicidad, aplicaLey: eLey, otrosImp: eOtrosImp, prestamo: cuotaE });

  // La regla "se paga / no se paga" se ajusta sola según el tipo y el certificado, salvo que se cambie a mano
  useEffect(() => { if (!aManual) setASePaga(seCobraAusencia(aTipo, aCert)); }, [aTipo, aCert, aManual]);

  // ----- Cálculo en vivo: formulario de pago -----
  const empPago = empleados.find((e) => e.id === pEmpleadoId);
  const pEsDia = pModalidad === "Por día";
  const pEsHora = pModalidad === "Por hora";
  const leyPago = { afp: n(pAfp), sfs: n(pSfs), isr: n(pIsr) };
  const calcP = calcularPago({ modo: pEsDia ? "dia" : "horas", dias: pDias, tarifaDia: pTarifaDia, hora: pHora, hOrd: pHOrd, hExt: pHExt, hDob: pHDob, ordinarioManual: pEsMonto ? pManual : undefined, bonos: pBonos, ley: leyPago, otrosImp: pOtrosImp, prestamo: pPrestamo, adelantos: pAdelantos, otros: pOtros, descAus: pDescAus });

  // Recalcula AFP/SFS/ISR automáticamente mientras no se hayan escrito a mano.
  useEffect(() => {
    if (!openPago || !pAuto) return;
    if (!empPago || empPago.aplicaLey === false) { setPAfp(""); setPSfs(""); setPIsr(""); return; }
    const base = calcularPago({ modo: pEsDia ? "dia" : "horas", dias: pDias, tarifaDia: pTarifaDia, hora: pHora, hOrd: pHOrd, hExt: pHExt, hDob: pHDob, ordinarioManual: pEsMonto ? pManual : undefined, bonos: pBonos, aplicaLey: true, periodicidad: periodicidadDe(pModalidad) });
    setPAfp(String(base.ley.afp)); setPSfs(String(base.ley.sfs)); setPIsr(String(base.ley.isr));
  }, [openPago, pAuto, pEmpleadoId, pModalidad, pHora, pHOrd, pHExt, pHDob, pDias, pTarifaDia, pManual, pEsMonto, pBonos]);

  // ================= Empleado =================
  function siguienteCodigo() {
    const nums = empleados.map((e) => parseInt(String(e.codigo || "").replace(/\D/g, ""), 10)).filter((x) => !isNaN(x));
    return "EMP-" + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, "0");
  }
  async function subirFotoCedula(evento, lado) {
    const archivo = evento.target.files && evento.target.files[0];
    evento.target.value = "";
    if (!archivo) return;
    try {
      const data = await comprimirImagen(archivo);
      if (lado === "frente") setEFotoFrente(data); else setEFotoReverso(data);
    } catch (err) { alert(err.message || "No se pudo cargar la foto."); }
  }
  async function subirFotoPerfil(evento) {
    const archivo = evento.target.files && evento.target.files[0];
    evento.target.value = "";
    if (!archivo) return;
    try { setEFotoPerfil(await comprimirImagen(archivo, 500, 0.8)); } catch (err) { alert(err.message || "No se pudo cargar la foto."); }
  }
  function abrirNuevoEmpleado() {
    setEFotoPerfil(""); setERefNombre(""); setERefTel(""); setEUrgNombre(""); setEUrgTel("");
    setEFotoFrente(""); setEFotoReverso(""); setEHoraAcordada("08:30"); setEJornada("8"); setEProporcional(true);
    setEditEmpId(null); setECodigo(siguienteCodigo()); setENombre(""); setECedula(""); setEDepto(""); setECargo(""); setETelefono("");
    setEIngreso(hoy); setEModalidad("Quincenal"); setEPagoDia(""); setEMensual(""); setEHora(""); setEHOrd(""); setEHExt(""); setEHDob("");
    setELey(true); setEOcultarHoras(false); setEOtrosImp(""); setEPrestamo(false); setEPrestMonto(""); setEPrestCuota(""); setEPrestSaldo("");
    setOpenEmp(true);
  }
  function abrirEditarEmpleado(e) {
    setEFotoPerfil(e.fotoPerfil || ""); setERefNombre(e.referidoNombre || ""); setERefTel(e.referidoTelefono || ""); setEUrgNombre(e.urgenciaNombre || ""); setEUrgTel(e.urgenciaTelefono || "");
    setEFotoFrente(e.fotoCedula || ""); setEFotoReverso(e.fotoCedulaReverso || ""); setEHoraAcordada(e.horaAcordada || ""); setEJornada(e.jornadaHoras ? String(e.jornadaHoras) : "8"); setEProporcional(e.pagoProporcional !== false);
    setEditEmpId(e.id); setECodigo(e.codigo || ""); setENombre(e.nombre || ""); setECedula(e.cedula || ""); setEDepto(e.departamento || "");
    setECargo(e.cargo || ""); setETelefono(e.telefono || ""); setEIngreso(e.fechaIngreso || hoy); setEModalidad(e.modalidad || e.periodicidad || "Quincenal"); setEPagoDia(e.pagoDia ? String(e.pagoDia) : "");
    const ppyEd = PERIODOS_POR_ANIO[periodicidadDe(e.modalidad || e.periodicidad)] || 12;
    const mensual = e.salarioMensual != null ? n(e.salarioMensual) : n(e.sueldo) * ppyEd / 12;
    setEMensual(mensual ? String(r2(mensual * 12 / ppyEd)) : ""); setEHora(e.salarioHora ? String(e.salarioHora) : "");
    setEHOrd(e.horasOrdinarias ? String(e.horasOrdinarias) : ""); setEHExt(e.horasExtras ? String(e.horasExtras) : ""); setEHDob(e.horasDobles ? String(e.horasDobles) : "");
    setELey(e.aplicaLey !== false); setEOcultarHoras(e.ocultarHorasRecibo === true); setEOtrosImp(e.otrosImpuestos ? String(e.otrosImpuestos) : "");
    const tiene = n(e.prestamoMonto) > 0 || n(e.prestamoSaldo) > 0;
    setEPrestamo(tiene); setEPrestMonto(e.prestamoMonto ? String(e.prestamoMonto) : ""); setEPrestCuota(e.prestamoCuota ? String(e.prestamoCuota) : ""); setEPrestSaldo(e.prestamoSaldo != null && tiene ? String(e.prestamoSaldo) : "");
    setOpenEmp(true);
  }
  function guardarEmpleado() {
    if (!eNombre.trim()) { alert("Escribe el nombre completo del empleado."); return; }
    if (eEsHora && !(eHora !== "" ? n(eHora) > 0 : n(ePagoDia) > 0)) { alert("Escribe el pago por hora (o el pago por día, y el sistema lo divide entre 8)."); return; }
    if (eEsDia && n(ePagoDia) <= 0) { alert("Escribe el pago por día."); return; }
    if (!eEsHora && !eEsDia && (!eMensual || n(eMensual) <= 0)) { alert(`Escribe el sueldo ${eModalidad === "Mensual" ? "mensual" : eModalidad.toLowerCase()}.`); return; }
    if (ePrestamo && n(ePrestMonto) <= 0) { alert("Escribe el monto del préstamo, o desmarca la opción de préstamo."); return; }
    if (ePrestamo && n(ePrestCuota) <= 0) { alert("Escribe la cuota que se le descontará en cada pago."); return; }
    const saldo = ePrestamo ? (ePrestSaldo !== "" ? n(ePrestSaldo) : n(ePrestMonto)) : 0;
    const datos = {
      codigo: eCodigo.trim(), nombre: eNombre.trim(), cedula: eCedula.trim(), departamento: eDepto.trim(), cargo: eCargo.trim(), telefono: eTelefono.trim(),
      fechaIngreso: eIngreso, modalidad: eModalidad, periodicidad: ePeriodicidad, pagoDia: n(ePagoDia),
      salarioMensual: eEsHora || eEsDia ? 0 : r2(mensualE), salarioHora: eEsHora ? r2(horaE * 100) / 100 : (eHora !== "" ? n(eHora) : 0),
      horasOrdinarias: eEsHora || eEsDia ? 0 : (eHOrd !== "" ? n(eHOrd) : 0), horasExtras: eEsHora || eEsDia ? 0 : n(eHExt), horasDobles: eEsHora || eEsDia ? 0 : n(eHDob),
      sueldo: eEsHora || eEsDia ? 0 : n(eMensual), aplicaLey: eLey, ocultarHorasRecibo: eOcultarHoras, otrosImpuestos: n(eOtrosImp),
      fotoCedula: eFotoFrente, fotoCedulaReverso: eFotoReverso,
      fotoPerfil: eFotoPerfil, referidoNombre: eRefNombre.trim(), referidoTelefono: eRefTel.trim(), urgenciaNombre: eUrgNombre.trim(), urgenciaTelefono: eUrgTel.trim(),
      horaAcordada: eHoraAcordada, jornadaHoras: n(eJornada) > 0 ? n(eJornada) : 8, pagoProporcional: eProporcional,
      prestamoMonto: ePrestamo ? n(ePrestMonto) : 0, prestamoCuota: ePrestamo ? n(ePrestCuota) : 0, prestamoSaldo: saldo,
    };
    if (editEmpId) {
      setEmpleados(empleados.map((e) => (e.id === editEmpId ? { ...e, ...datos } : e)));
    } else {
      setEmpleados([...empleados, { id: uid(), ...datos, activo: true, creadoEn: new Date().toISOString() }]);
    }
    setOpenEmp(false); setEditEmpId(null);
  }
  function alternarActivo(e) {
    setEmpleados(empleados.map((x) => (x.id === e.id ? { ...x, activo: x.activo === false } : x)));
  }
  function eliminarEmpleado(e) {
    if (pagosNomina.some((p) => p.empleadoId === e.id)) { alert("Este empleado ya tiene pagos registrados, no se puede eliminar. Puede desactivarlo para que no aparezca al pagar."); return; }
    if (!window.confirm(`¿Eliminar a ${e.nombre}?`)) return;
    setEmpleados(empleados.filter((x) => x.id !== e.id));
  }

  // ================= Pago =================
  // Suma las horas / días registrados (sin pagar) de un empleado entre dos fechas
  function resumenRegistro(empId, desde, hasta, pagoIdPermitido) {
    const regs = registroHoras.filter((r) => r.empleadoId === empId && r.fecha >= desde && r.fecha <= hasta && (!r.pagoId || r.pagoId === pagoIdPermitido));
    const horas = r2(regs.reduce((s2, r) => s2 + horasPagoRegistro(r), 0));
    const dias = r2(regs.filter((r) => !r.diaExtra && !esSabadoReg(r)).reduce((s2, r) => s2 + diasRegistro(r), 0));
    const extra = r2(regs.filter((r) => r.diaExtra).reduce((s2, r) => s2 + n(r.montoExtra), 0));
    const hExt = r2(regs.reduce((s2, r) => s2 + horasExtraReg(r), 0));
    const hDob = r2(regs.reduce((s2, r) => s2 + horasDoblesReg(r), 0));
    return { regs, horas, dias, extra, hExt, hDob };
  }
  function resumenAusencias(empId, desde, hasta, pagoIdPermitido) {
    const lista = ausencias.filter((a) => a.empleadoId === empId && a.fecha >= desde && a.fecha <= hasta && (!a.pagoId || a.pagoId === pagoIdPermitido));
    return { lista, pagadas: lista.filter((a) => a.sePaga).length, noPagadas: lista.filter((a) => !a.sePaga).length };
  }
  const valorDiaEmpleado = (emp) => r2(n(emp.salarioMensual != null ? emp.salarioMensual : n(emp.sueldo) * (PERIODOS_POR_ANIO[periodicidadDe(emp.modalidad || emp.periodicidad)] || 12) / 12) / 23.83);
  function cargarEmpleadoEnPago(emp, rango) {
    const modalidad = emp.modalidad || emp.periodicidad || "Quincenal";
    setPModalidad(modalidad);
    setPOtrosImp(emp.otrosImpuestos ? String(emp.otrosImpuestos) : "");
    const cuota = n(emp.prestamoSaldo) > 0 ? Math.min(n(emp.prestamoCuota), n(emp.prestamoSaldo)) : 0;
    setPPrestamo(cuota ? String(r2(cuota)) : "");
    setPHExt(""); setPHDob("");
    if (modalidad === "Por hora" || modalidad === "Por día") {
      const desde = rango?.desde || lunesActual, hasta = rango?.hasta || sumarDias(lunesActual, 6);
      setPDesde(desde); setPHasta(hasta);
      const res = resumenRegistro(emp.id, desde, hasta);
      const aus = resumenAusencias(emp.id, desde, hasta);
      const jornada = n(emp.jornadaHoras) > 0 ? n(emp.jornadaHoras) : 8;
      const tarifaDia = n(emp.pagoDia) > 0 ? n(emp.pagoDia) : tarifaDiaDe(emp.cargo);
      setPTarifaDia(String(tarifaDia)); setPDias(String(r2(res.dias + aus.pagadas))); setPDiasAus(String(aus.pagadas)); setPDescAus("");
      setPHora(String(n(emp.salarioHora) > 0 ? n(emp.salarioHora) : r2(tarifaDia / 8 * 100) / 100)); setPHOrd(String(r2(res.horas + aus.pagadas * jornada)));
      setPPeriodo(`Semana del ${fmtFecha(desde)} al ${fmtFecha(hasta)}`);
      setPBonos(res.extra ? String(res.extra) : "");
      setPHExt(res.hExt ? String(res.hExt) : ""); setPHDob(res.hDob ? String(res.hDob) : "");
    } else {
      const ppy = PERIODOS_POR_ANIO[periodicidadDe(modalidad)] || 12;
      const mensual = emp.salarioMensual != null ? n(emp.salarioMensual) : n(emp.sueldo) * ppy / 12;
      const hora = n(emp.salarioHora) > 0 ? n(emp.salarioHora) : r2(mensual / HORAS_MES * 10000) / 10000;
      setPHora(String(hora));
      setPHOrd(String(n(emp.horasOrdinarias) > 0 ? emp.horasOrdinarias : r2(HORAS_MES * 12 / ppy)));
      setPHExt(emp.horasExtras ? String(emp.horasExtras) : ""); setPHDob(emp.horasDobles ? String(emp.horasDobles) : "");
      setPDias(""); setPTarifaDia("");
      const per = rango || rangoDelPeriodo(modalidad, hoy);
      setPDesde(per.desde); setPHasta(per.hasta);
      const aus = resumenAusencias(emp.id, per.desde, per.hasta);
      setPDescAus(aus.noPagadas ? String(r2(aus.noPagadas * valorDiaEmpleado(emp))) : ""); setPDiasAus(String(aus.noPagadas));
      const ex = resumenRegistro(emp.id, per.desde, per.hasta).extra;
      setPBonos(ex ? String(ex) : "");
    }
  }
  function recargarDelRegistro() {
    if (!empPago) return;
    const aus = resumenAusencias(empPago.id, pDesde, pHasta, editPagoId);
    if (pEsHora || pEsDia) {
      const res = resumenRegistro(empPago.id, pDesde, pHasta, editPagoId);
      const jornada = n(empPago.jornadaHoras) > 0 ? n(empPago.jornadaHoras) : 8;
      setPDias(String(r2(res.dias + aus.pagadas))); setPHOrd(String(r2(res.horas + aus.pagadas * jornada))); setPDiasAus(String(aus.pagadas));
      setPHExt(res.hExt ? String(res.hExt) : ""); setPHDob(res.hDob ? String(res.hDob) : "");
      if (!pPeriodo.trim()) setPPeriodo(`Semana del ${fmtFecha(pDesde)} al ${fmtFecha(pHasta)}`);
    } else {
      setPDescAus(aus.noPagadas ? String(r2(aus.noPagadas * valorDiaEmpleado(empPago))) : ""); setPDiasAus(String(aus.noPagadas));
    }
    const ex = resumenRegistro(empPago.id, pDesde, pHasta, editPagoId).extra;
    if (ex) setPBonos(String(ex));
  }
  function limpiarPago() {
    setPHora(""); setPHOrd(""); setPHExt(""); setPHDob(""); setPManual(""); setPEsMonto(false); setPBonos(""); setPAfp(""); setPSfs(""); setPIsr("");
    setPOtrosImp(""); setPPrestamo(""); setPAdelantos(""); setPOtros(""); setPNota(""); setPFecha(hoy); setPMetodo("Efectivo"); setPPeriodo(""); setPDias(""); setPTarifaDia(""); setPDesde(""); setPHasta(""); setPModalidad("Quincenal"); setPDescAus(""); setPDiasAus("");
  }
  function abrirNuevoPago(emp, rango) {
    setEditPagoId(null); limpiarPago(); setPAuto(true);
    setPEmpleadoId(emp ? emp.id : "");
    if (emp) { cargarEmpleadoEnPago(emp, rango); setPAuto(emp.aplicaLey !== false); }
    setOpenPago(true);
  }
  function abrirPagoRegalia(emp, monto, anio) {
    setEditPagoId(null); limpiarPago(); setPAuto(false);
    setPEmpleadoId(emp.id); setPEsMonto(true); setPManual(String(r2(monto))); setPPeriodo(`Regalía pascual ${anio}`);
    setPNota("Regalía pascual (1/12 del salario ordinario del año)");
    setOpenPago(true);
  }
  function abrirEditarPago(p) {
    setEditPagoId(p.id); setPAuto(false);
    setPEmpleadoId(p.empleadoId || ""); setPPeriodo(p.periodo || ""); setPFecha(p.fecha || hoy);
    const porDia = p.modalidad === "Por día";
    const porHoras = n(p.salarioHora) > 0 && !porDia;
    setPModalidad(p.modalidad || "Quincenal"); setPDias(p.dias ? String(p.dias) : ""); setPTarifaDia(p.tarifaDia ? String(p.tarifaDia) : "");
    setPDesde(p.desde || ""); setPHasta(p.hasta || "");
    setPEsMonto(!porHoras && !porDia); setPManual(!porHoras && !porDia ? String(p.salarioOrdinario || p.sueldoBase || "") : "");
    setPHora(porHoras ? String(p.salarioHora) : ""); setPHOrd(p.horasOrdinarias ? String(p.horasOrdinarias) : "");
    setPHExt(p.horasExtras ? String(p.horasExtras) : ""); setPHDob(p.horasDobles ? String(p.horasDobles) : "");
    setPBonos(p.bonos ? String(p.bonos) : "");
    setPAfp(p.afp ? String(p.afp) : ""); setPSfs(p.sfs ? String(p.sfs) : ""); setPIsr(p.isr ? String(p.isr) : ""); setPOtrosImp(p.otrosImpuestos ? String(p.otrosImpuestos) : "");
    setPDescAus(p.descAusencias ? String(p.descAusencias) : ""); setPDiasAus(p.diasAusencia ? String(p.diasAusencia) : "");
    setPPrestamo(p.prestamo ? String(p.prestamo) : ""); setPAdelantos(p.adelantos ? String(p.adelantos) : ""); setPOtros(p.otrosDescuentos ? String(p.otrosDescuentos) : "");
    setPMetodo(p.metodo || "Efectivo"); setPNota(p.nota || "");
    setOpenPago(true);
  }
  function elegirEmpleadoPago(id) {
    setPEmpleadoId(id);
    const emp = empleados.find((e) => e.id === id);
    if (emp && !editPagoId) { setPEsMonto(false); setPManual(""); cargarEmpleadoEnPago(emp); setPAuto(emp.aplicaLey !== false); }
  }

  function sincronizarMovimiento(pagoId, metodoFinal, montoFinal, descripcionFinal) {
    if (!setMovimientosBancarios) return;
    const clave = "nom-" + pagoId;
    const movExistente = movimientosBancarios.find((m) => m.gastoId === clave);
    const corresponde = metodoFinal === "Transferencia" && montoFinal > 0;
    if (corresponde && !movExistente) {
      const cuentaPred = cuentasBancarias.find((c) => c.esPredeterminada) || cuentasBancarias.find((c) => !esCuentaCredito(c));
      if (cuentaPred) {
        setMovimientosBancarios([...movimientosBancarios, {
          id: uid(), cuentaId: cuentaPred.id, tipo: "Pago de nómina (transferencia)", monto: Number(montoFinal),
          descripcion: descripcionFinal, fechaHora: new Date().toISOString(), gastoId: clave,
        }]);
      } else {
        alert("El pago se guardó, pero no se pudo debitar en Bancos porque todavía no tienes ninguna cuenta bancaria creada. Ve a la opción \"Bancos\" y crea una cuenta.");
      }
    } else if (corresponde && movExistente && (Number(movExistente.monto) !== Number(montoFinal) || movExistente.descripcion !== descripcionFinal)) {
      setMovimientosBancarios(movimientosBancarios.map((m) => (m.id === movExistente.id ? { ...m, monto: Number(montoFinal), descripcion: descripcionFinal } : m)));
    } else if (!corresponde && movExistente) {
      setMovimientosBancarios(movimientosBancarios.filter((m) => m.id !== movExistente.id));
    }
  }
  // Ajusta el saldo del préstamo del empleado cuando se guarda, edita o elimina un pago con cuota.
  function ajustarSaldoPrestamo(empleadoId, cuotaAnterior, cuotaNueva) {
    const diferencia = n(cuotaAnterior) - n(cuotaNueva);
    if (!diferencia) return;
    setEmpleados((prev) => prev.map((e) => {
      if (e.id !== empleadoId) return e;
      const tope = n(e.prestamoMonto) || Infinity;
      return { ...e, prestamoSaldo: Math.min(Math.max(r2(n(e.prestamoSaldo) + diferencia), 0), tope) };
    }));
  }

  function guardarPago() {
    const emp = empleados.find((e) => e.id === pEmpleadoId);
    if (!emp) { alert("Elige el empleado."); return; }
    if (!pPeriodo.trim()) { alert("Escribe el período que se está pagando (por ejemplo: 1 al 15 de noviembre)."); return; }
    if (calcP.ordinario <= 0 && !(n(pBonos) > 0)) { alert(pEsMonto ? "Escribe el monto a pagar." : pEsDia ? "Revisa los días trabajados y el pago por día: el salario no puede ser cero." : "Revisa el salario por hora y las horas ordinarias: el salario ordinario no puede ser cero."); return; }
    if (calcP.neto < 0) { alert("Los descuentos no pueden ser mayores que lo que gana el empleado."); return; }
    if (n(pPrestamo) > 0 && !editPagoId && n(pPrestamo) > n(emp.prestamoSaldo) + 0.009) { alert("La cuota del préstamo es mayor que el saldo pendiente (" + money(emp.prestamoSaldo) + ")."); return; }
    const datos = {
      empleadoId: emp.id, empleadoNombre: emp.nombre, periodo: pPeriodo.trim(), fecha: pFecha,
      modalidad: pEsMonto ? "Regalía" : pModalidad, dias: pEsDia ? n(pDias) : 0, tarifaDia: pEsDia ? n(pTarifaDia) : 0,
      salarioHora: pEsMonto || pEsDia ? 0 : n(pHora), horasOrdinarias: pEsMonto || pEsDia ? 0 : n(pHOrd), horasExtras: n(pHExt), horasDobles: n(pHDob),
      salarioOrdinario: calcP.ordinario, sueldoBase: calcP.ordinario, pagoExtras: calcP.pagoExtras, pagoDobles: calcP.pagoDobles,
      bonos: n(pBonos), adicionales: r2(calcP.pagoExtras + calcP.pagoDobles + n(pBonos)), totalGanado: calcP.totalGanado,
      afp: n(pAfp), sfs: n(pSfs), isr: n(pIsr), otrosImpuestos: n(pOtrosImp), prestamo: n(pPrestamo), adelantos: n(pAdelantos), otrosDescuentos: n(pOtros),
      descAusencias: n(pDescAus), diasAusencia: n(pDiasAus),
      descuentos: calcP.totalDesc, neto: calcP.neto, metodo: pMetodo, nota: pNota.trim(),
    };
    const desc = `Nómina: ${emp.nombre} · ${pPeriodo.trim()}`;
    if (editPagoId) {
      const anterior = pagosNomina.find((p) => p.id === editPagoId);
      setPagosNomina(pagosNomina.map((p) => (p.id === editPagoId ? { ...p, ...datos } : p)));
      sincronizarMovimiento(editPagoId, pMetodo, calcP.neto, desc);
      ajustarSaldoPrestamo(emp.id, anterior?.prestamo, datos.prestamo);
      // Al editar un pago, las horas y ausencias que se cargaron ahora también quedan marcadas como pagadas
      if (setAusencias && !pEsMonto && pDesde && pHasta) {
        setAusencias((prev) => prev.map((a) => (a.empleadoId === emp.id && a.fecha >= pDesde && a.fecha <= pHasta && !a.pagoId ? { ...a, pagoId: editPagoId } : a)));
      }
      if (setRegistroHoras && !pEsMonto && pDesde && pHasta) {
        setRegistroHoras((prev) => prev.map((r) => (r.empleadoId === emp.id && r.fecha >= pDesde && r.fecha <= pHasta && !r.pagoId ? { ...r, pagoId: editPagoId } : r)));
      }
    } else {
      const nuevo = { id: uid(), ...datos, creadoEn: new Date().toISOString() };
      setPagosNomina([...pagosNomina, nuevo]);
      // Marca como pagadas las horas del registro que se incluyeron en este pago
      if (setAusencias && !pEsMonto && pDesde && pHasta) {
        setAusencias((prev) => prev.map((a) => (a.empleadoId === emp.id && a.fecha >= pDesde && a.fecha <= pHasta && !a.pagoId ? { ...a, pagoId: nuevo.id } : a)));
      }
      if (setRegistroHoras && !pEsMonto && pDesde && pHasta) {
        setRegistroHoras((prev) => prev.map((r) => (r.empleadoId === emp.id && r.fecha >= pDesde && r.fecha <= pHasta && !r.pagoId ? { ...r, pagoId: nuevo.id } : r)));
      }
      sincronizarMovimiento(nuevo.id, pMetodo, calcP.neto, desc);
      ajustarSaldoPrestamo(emp.id, 0, datos.prestamo);
    }
    setOpenPago(false); setEditPagoId(null);
  }
  function eliminarPago(p) {
    if (!window.confirm(`¿Eliminar el pago de ${p.empleadoNombre} (${fmtTexto(p.periodo)})?`)) return;
    setPagosNomina(pagosNomina.filter((x) => x.id !== p.id));
    if (setMovimientosBancarios) setMovimientosBancarios(movimientosBancarios.filter((m) => m.gastoId !== "nom-" + p.id));
    if (n(p.prestamo) > 0) ajustarSaldoPrestamo(p.empleadoId, p.prestamo, 0);
    if (setRegistroHoras) setRegistroHoras((prev) => prev.map((r) => (r.pagoId === p.id ? { ...r, pagoId: "" } : r)));
    if (setAusencias) setAusencias((prev) => prev.map((a) => (a.pagoId === p.id ? { ...a, pagoId: "" } : a)));
  }

  // ================= Registro de horas (entrada / salida) =================
  const horasRegistro = horasEntre(rEntrada, rSalida, rDescanso);
  const empReg = empleados.find((e) => e.id === rEmpleadoId);
  const tardanzaReg = tardanzaMin(rEntrada, empReg?.horaAcordada);
  const diasBase = diasDelRegistro(horasRegistro, empReg);
  const diasReg = rDiaExtra || rTipoDia === "sabado" ? 0 : diasBase;
  const extraReg = rDiaExtra || rTipoDia === "sabado" ? 0 : Math.min(horasRegistro, horasDespuesDe(rEntrada, rSalida, HORA_CORTE_EXTRA));
  const esFinSemanaReg = esFinDeSemana(rFecha);
  function cambiarFechaHora(f) { setRFecha(f); if (!editHoraId) setRTipoDia(tipoDiaPorFecha(f)); }
  function elegirEmpleadoHora(id) {
    setREmpleadoId(id);
    const emp = empleados.find((e) => e.id === id);
    if (emp && !editHoraId && emp.horaAcordada) setREntrada(emp.horaAcordada);
  }
  function limpiarFormHora() {
    setEditHoraId(null); setRFecha(hoy); setREntrada("08:00"); setRSalida("17:00"); setRDescanso("0"); setRNota(""); setRTipoDia(tipoDiaPorFecha(hoy)); setRMontoExtra("");
  }
  function guardarHora() {
    const emp = empleados.find((e) => e.id === rEmpleadoId);
    if (!emp) { alert("Elige el empleado."); return; }
    if (!rFecha) { alert("Elige la fecha."); return; }
    if (!rEntrada || !rSalida) { alert("Escribe la hora de entrada y la de salida."); return; }
    if (rDiaExtra && !(n(rMontoExtra) > 0)) { alert("Escribe cuánto se le va a pagar por este día extra."); return; }
    if (horasRegistro <= 0) { alert("Las horas trabajadas dan cero. Revisa la entrada, la salida y el descanso."); return; }
    const datos = { empleadoId: emp.id, empleadoNombre: emp.nombre, fecha: rFecha, entrada: rEntrada, salida: rSalida, descansoMin: n(rDescanso), horas: horasRegistro, tardanzaMin: tardanzaReg, diasPago: diasReg, diaExtra: rDiaExtra, tipoDia: rTipoDia === "normal" ? "" : rTipoDia, montoExtra: rDiaExtra ? n(rMontoExtra) : 0, nota: rNota.trim() };
    if (editHoraId) {
      setRegistroHoras(registroHoras.map((r) => (r.id === editHoraId ? { ...r, ...datos } : r)));
    } else {
      if (registroHoras.some((r) => r.empleadoId === emp.id && r.fecha === rFecha) && !window.confirm(`${emp.nombre} ya tiene horas registradas el ${rFecha}. ¿Agregar otra entrada ese día?`)) return;
      setRegistroHoras([...registroHoras, { id: uid(), ...datos, pagoId: "", creadoEn: new Date().toISOString() }]);
    }
    limpiarFormHora();
  }
  // Sube la página hasta el formulario cuando se pulsa el lápiz de un registro
  function irAlFormulario(id) { setTimeout(() => { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 50); }
  function abrirEditarHora(r) {
    if (r.pagoId) { alert("Estas horas ya fueron pagadas. Si necesita corregirlas, elimine primero el pago correspondiente."); return; }
    setEditHoraId(r.id); setREmpleadoId(r.empleadoId); setRFecha(r.fecha); setREntrada(r.entrada || ""); setRSalida(r.salida || ""); setRDescanso(String(r.descansoMin || 0)); setRNota(r.nota || ""); setRTipoDia(r.diaExtra ? (r.tipoDia || "finde") : (r.tipoDia === "sabado" ? "sabado" : "normal")); setRMontoExtra(r.montoExtra ? String(r.montoExtra) : "");
    irAlFormulario("form-horas");
  }
  function eliminarHora(r) {
    if (r.pagoId) { alert("Estas horas ya fueron pagadas. Elimine primero el pago si necesita quitarlas."); return; }
    if (!window.confirm(`¿Eliminar el registro de ${r.empleadoNombre} del ${fmtFecha(r.fecha)}?`)) return;
    setRegistroHoras(registroHoras.filter((x) => x.id !== r.id));
  }
  const registrosRango = registroHoras
    .filter((r) => r.fecha >= hDesde && r.fecha <= hHasta && (hFiltroEmp === "todos" || r.empleadoId === hFiltroEmp))
    .sort((a, b) => (a.fecha + (a.entrada || "")).localeCompare(b.fecha + (b.entrada || "")));
  // Resumen por empleado: lo que está pendiente de pagar en el rango
  const resumenPorEmpleado = empleados.filter((e) => e.activo !== false).map((e) => {
    const regs = registroHoras.filter((r) => r.empleadoId === e.id && r.fecha >= hDesde && r.fecha <= hHasta && !r.pagoId);
    const aus0 = resumenAusencias(e.id, hDesde, hHasta);
    const horas = r2(regs.reduce((s2, r) => s2 + horasPagoRegistro(r), 0) + aus0.pagadas * (n(e.jornadaHoras) > 0 ? n(e.jornadaHoras) : 8));
    const aus = aus0;
    const dias = r2(regs.filter((r) => !r.diaExtra && !esSabadoReg(r)).reduce((s2, r) => s2 + diasRegistro(r), 0) + aus.pagadas);
    const hExtP = r2(regs.reduce((s2, r) => s2 + horasExtraReg(r), 0));
    const hDobP = r2(regs.reduce((s2, r) => s2 + horasDoblesReg(r), 0));
    const extraDias = r2(regs.filter((r) => r.diaExtra).reduce((s2, r) => s2 + n(r.montoExtra), 0));
    const modalidad = e.modalidad || e.periodicidad || "Quincenal";
    const tarifaDia = n(e.pagoDia) > 0 ? n(e.pagoDia) : tarifaDiaDe(e.cargo);
    const tarifaHora = n(e.salarioHora) > 0 ? n(e.salarioHora) : tarifaDia / 8;
    const monto = r2((modalidad === "Por día" ? dias * tarifaDia : modalidad === "Por hora" ? horas * tarifaHora : 0) + ((modalidad === "Por día" || modalidad === "Por hora") ? hExtP * tarifaHora * RECARGO_EXTRA + hDobP * tarifaHora * RECARGO_DOBLE : 0) + extraDias);
    return { e, regs, horas, dias, modalidad, monto };
  }).filter((x) => x.regs.length > 0 || x.modalidad === "Por hora" || x.modalidad === "Por día");
  const totalPendientePagar = resumenPorEmpleado.reduce((s2, x) => s2 + x.monto, 0);

  // ================= Ausencias =================
  function limpiarFormAusencia() {
    setEditAusId(null); setAFecha(hoy); setATipo("Enfermedad"); setAManual(false); setACert(""); setANota("");
  }
  async function subirCertificado(evento) {
    const archivo = evento.target.files && evento.target.files[0];
    evento.target.value = "";
    if (!archivo) return;
    try { setACert(await comprimirImagen(archivo)); } catch (err) { alert(err.message || "No se pudo cargar la foto."); }
  }
  function guardarAusencia() {
    const emp = empleados.find((e) => e.id === aEmpleadoId);
    if (!emp) { alert("Elige el empleado."); return; }
    if (!aFecha) { alert("Elige la fecha de la ausencia."); return; }
    if (!editAusId && ausencias.some((a) => a.empleadoId === emp.id && a.fecha === aFecha) && !window.confirm(`${emp.nombre} ya tiene una ausencia registrada el ${aFecha}. ¿Agregar otra?`)) return;
    const datos = { empleadoId: emp.id, empleadoNombre: emp.nombre, fecha: aFecha, tipo: aTipo, sePaga: aSePaga, certificado: aCert, nota: aNota.trim() };
    if (editAusId) setAusencias(ausencias.map((a) => (a.id === editAusId ? { ...a, ...datos } : a)));
    else setAusencias([...ausencias, { id: uid(), ...datos, pagoId: "", creadoEn: new Date().toISOString() }]);
    limpiarFormAusencia();
  }
  function abrirEditarAusencia(a) {
    if (a.pagoId) { alert("Esta ausencia ya se incluyó en un pago. Si necesita corregirla, elimine primero el pago correspondiente."); return; }
    setEditAusId(a.id); setAEmpleadoId(a.empleadoId); setAFecha(a.fecha); setATipo(a.tipo || "Otro"); setACert(a.certificado || ""); setANota(a.nota || "");
    setAManual(true); setASePaga(!!a.sePaga);
    irAlFormulario("form-ausencia");
  }
  function eliminarAusencia(a) {
    if (a.pagoId) { alert("Esta ausencia ya se incluyó en un pago. Elimine primero el pago si necesita quitarla."); return; }
    if (!window.confirm(`¿Eliminar la ausencia de ${a.empleadoNombre} del ${fmtFecha(a.fecha)}?`)) return;
    setAusencias(ausencias.filter((x) => x.id !== a.id));
  }
  const ausenciasRango = ausencias
    .filter((a) => a.fecha >= hDesde && a.fecha <= hHasta && (hFiltroEmp === "todos" || a.empleadoId === hFiltroEmp))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  function descargarRecibo(p) {
    const pdf = generarReciboNominaPDF(p, empleados.find((e) => e.id === p.empleadoId), negocio, registroHoras.filter((r) => r.pagoId === p.id));
    pdf.save(`Recibo-nomina-${(p.empleadoNombre || "").replace(/\s+/g, "-")}-${p.fecha}.pdf`);
  }
  async function compartirRecibo(p) {
    const pdf = generarReciboNominaPDF(p, empleados.find((e) => e.id === p.empleadoId), negocio, registroHoras.filter((r) => r.pagoId === p.id));
    const nombre = `Recibo-nomina-${(p.empleadoNombre || "").replace(/\s+/g, "-")}-${p.fecha}.pdf`;
    try {
      const archivo = new File([pdf.output("blob")], nombre, { type: "application/pdf" });
      if (navigator.canShare && navigator.canShare({ files: [archivo] })) { await navigator.share({ files: [archivo], title: "Recibo de pago de nómina" }); return; }
    } catch (err) { if (err && err.name === "AbortError") return; }
    pdf.save(nombre);
  }

  const mesActual = hoy.slice(0, 7);
  // ----- Reporte por semana / quincena / mes -----
  const repRango = rangoDelPeriodo(repTipo, repRef);
  const repEnRango = (f) => f >= repRango.desde && f <= repRango.hasta;
  const repEmpleados = empleados.filter((e) => repEmp === "todos" || e.id === repEmp);
  const jornadaDe = (e) => (e && n(e.jornadaHoras) > 0 ? n(e.jornadaHoras) : 8);
  const horasExtraDe = (r) => horasExtraReg(r);
  const repFilas = repEmpleados.map((e) => {
    const regs = registroHoras.filter((r) => r.empleadoId === e.id && repEnRango(r.fecha));
    const normales = regs.filter((r) => !r.diaExtra && !esSabadoReg(r));
    const sabados = regs.filter(esSabadoReg);
    const extras = regs.filter((r) => r.diaExtra);
    const pagos = pagosNomina.filter((p) => p.empleadoId === e.id && repEnRango(p.fecha));
    const aus = ausencias.filter((a) => a.empleadoId === e.id && repEnRango(a.fecha));
    return {
      e, regs, extras, pagos, aus,
      dias: r2(normales.reduce((s2, r) => s2 + diasRegistro(r), 0)),
      horas: r2(normales.reduce((s2, r) => s2 + n(r.horas), 0)),
      horasExtra: r2(normales.reduce((s2, r) => s2 + horasExtraDe(r), 0)),
      horasDobles: r2(sabados.reduce((s2, r) => s2 + n(r.horas), 0)),
      feriados: extras.filter((r) => r.tipoDia === "feriado").length,
      findes: extras.filter((r) => r.tipoDia !== "feriado").length,
      montoExtras: r2(extras.reduce((s2, r) => s2 + n(r.montoExtra), 0)),
      ganado: r2(pagos.reduce((s2, p) => s2 + n(p.totalGanado), 0)),
      descuentos: r2(pagos.reduce((s2, p) => s2 + n(p.descuentos), 0)),
      neto: r2(pagos.reduce((s2, p) => s2 + n(p.neto), 0)),
    };
  }).filter((f) => f.regs.length || f.pagos.length || f.aus.length);
  const repTot = repFilas.reduce((t, f) => ({
    dias: t.dias + f.dias, horas: t.horas + f.horas, horasExtra: t.horasExtra + f.horasExtra, horasDobles: t.horasDobles + f.horasDobles, feriados: t.feriados + f.feriados, findes: t.findes + f.findes,
    montoExtras: t.montoExtras + f.montoExtras, aus: t.aus + f.aus.length, ganado: t.ganado + f.ganado, descuentos: t.descuentos + f.descuentos, neto: t.neto + f.neto,
  }), { dias: 0, horas: 0, horasExtra: 0, horasDobles: 0, feriados: 0, findes: 0, montoExtras: 0, aus: 0, ganado: 0, descuentos: 0, neto: 0 });
  const repDiasExtra = repFilas.flatMap((f) => f.extras.map((r) => ({ r, e: f.e }))).sort((a, b) => a.r.fecha.localeCompare(b.r.fecha));
  const repHorasExtra = repFilas.flatMap((f) => f.regs.filter((r) => horasExtraReg(r) > 0 || horasDoblesReg(r) > 0).map((r) => ({ r, e: f.e, extra: r2(horasExtraReg(r) || horasDoblesReg(r)), tipo: horasDoblesReg(r) > 0 ? "Sábado (doble)" : "Después de las 6:00 PM" }))).sort((a, b) => a.r.fecha.localeCompare(b.r.fecha));
  function moverReporte(dir) { setRepRef(dir < 0 ? sumarDias(repRango.desde, -1) : sumarDias(repRango.hasta, 1)); }

  const pagadoMes = pagosNomina.filter((p) => (p.fecha || "").slice(0, 7) === mesActual).reduce((s, p) => s + (Number(p.neto) || 0), 0);
  const activos = empleados.filter((e) => e.activo !== false);
  const nominaPorPeriodo = activos.reduce((s, e) => s + (Number(e.sueldo) || 0), 0);
  const meses = [...new Set(pagosNomina.map((p) => (p.fecha || "").slice(0, 7)).filter(Boolean))].sort().reverse();
  const pagosFiltrados = filtroMes === "todos" ? pagosNomina : pagosNomina.filter((p) => (p.fecha || "").slice(0, 7) === filtroMes);
  const ingresoDe = (p) => Number(p.totalGanado) || ((Number(p.sueldoBase) || 0) + (Number(p.adicionales) || 0));
  const leyDe = (p) => (Number(p.afp) || 0) + (Number(p.sfs) || 0) + (Number(p.isr) || 0);
  const totBruto = pagosFiltrados.reduce((s, p) => s + ingresoDe(p), 0);
  const totLey = pagosFiltrados.reduce((s, p) => s + leyDe(p), 0);
  const totNeto = pagosFiltrados.reduce((s, p) => s + (Number(p.neto) || 0), 0);
  // Regalía pascual: 1/12 del salario ordinario devengado en el año
  const regalias = activos.map((e) => {
    const devengado = pagosNomina
      .filter((p) => p.empleadoId === e.id && (p.fecha || "").slice(0, 4) === anioRegalia && !String(p.periodo || "").startsWith("Regalía"))
      .reduce((s, p) => s + (Number(p.salarioOrdinario) || Number(p.sueldoBase) || 0), 0);
    const yaPagada = pagosNomina.some((p) => p.empleadoId === e.id && p.periodo === `Regalía pascual ${anioRegalia}`);
    return { e, devengado, regalia: r2(devengado / 12), yaPagada };
  });
  const grid2 = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 };
  const grid3 = { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 };

  return (
    <div>
      <div className="hw-header">
        <div><div className="hw-title">Nómina</div><div className="hw-sub">{activos.length} empleados activos · Pagado este mes: {money(pagadoMes)}</div></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="hw-btn ghost" onClick={abrirNuevoEmpleado}><Plus size={15} /> Nuevo empleado</button>
          <button className="hw-btn" onClick={() => abrirNuevoPago(null)}><Plus size={15} /> Registrar pago</button>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <button className={"hw-btn small " + (vista === "pagos" ? "" : "ghost")} onClick={() => setVista("pagos")}>Pagos</button>
        <button className={"hw-btn small " + (vista === "horas" ? "" : "ghost")} onClick={() => setVista("horas")}>Horas</button>
        <button className={"hw-btn small " + (vista === "empleados" ? "" : "ghost")} onClick={() => setVista("empleados")}>Empleados</button>
        <button className={"hw-btn small " + (vista === "regalia" ? "" : "ghost")} onClick={() => setVista("regalia")}>Regalía pascual</button>
        <button className={"hw-btn small " + (vista === "reporte" ? "" : "ghost")} onClick={() => setVista("reporte")}>Reporte</button>
        <button className={"hw-btn small " + (vista === "ponche" ? "" : "ghost")} onClick={() => setVista("ponche")}>Ponche</button>
      </div>

      {vista === "ponche" && <PonchePanel empleados={empleados} registroHoras={registroHoras} setRegistroHoras={setRegistroHoras} recargarHoras={recargarHoras} />}

      {vista === "pagos" && (
        <div className="hw-panel">
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "10px 14px" }}>
            <span style={{ fontSize: 13, color: "var(--muted)" }}>Mes:</span>
            <select className="hw-input" style={{ width: "auto" }} value={filtroMes} onChange={(e) => setFiltroMes(e.target.value)}>
              <option value="todos">Todos</option>
              {meses.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <span style={{ fontSize: 13, marginLeft: "auto" }}>
              Total ganado: <b>{money(totBruto)}</b> · Desc. de ley: <b>{money(totLey)}</b> · Neto pagado: <b>{money(totNeto)}</b>
            </span>
          </div>
          <table className="hw-table">
            <thead><tr><th>Fecha</th><th>Empleado</th><th>Período</th><th>Total ganado</th><th>Desc. ley</th><th>Otros desc.</th><th>Neto ganado</th><th>Método</th><th></th></tr></thead>
            <tbody>
              {[...pagosFiltrados].sort((a, b) => (b.creadoEn || "").localeCompare(a.creadoEn || "")).map((p) => {
                const ley = leyDe(p);
                const otros = (Number(p.descuentos) || 0) - ley;
                return (
                  <tr key={p.id}>
                    <td>{fmtFecha(p.fecha)}</td>
                    <td>{p.empleadoNombre}</td>
                    <td>{fmtTexto(p.periodo)}</td>
                    <td>{money(ingresoDe(p))}</td>
                    <td>{ley ? money(ley) : "—"}</td>
                    <td>{otros > 0.004 ? money(otros) : "—"}</td>
                    <td><b>{money(p.neto)}</b>{p.metodo === "Transferencia" && <span className="hw-badge blue" style={{ marginLeft: 6 }}>Auto</span>}</td>
                    <td>{p.metodo}</td>
                    <td style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button className="hw-btn small" onClick={() => setRecibo(p)}>Recibo</button>
                      <button className="hw-btn ghost small" onClick={() => abrirEditarPago(p)}><Edit2 size={13} /></button>
                      <button className="hw-btn ghost small" onClick={() => eliminarPago(p)}><X size={13} /></button>
                    </td>
                  </tr>
                );
              })}
              {pagosFiltrados.length === 0 && <tr><td colSpan={9} className="hw-empty">Aún no has registrado ningún pago de nómina</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {vista === "horas" && (
        <div>
          <div id="form-horas" className="hw-panel" style={{ padding: "12px 14px", marginBottom: 12, scrollMarginTop: 12 }}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>{editHoraId ? "Editar horas" : "Registrar entrada y salida"}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, alignItems: "end" }}>
              <FieldRow label="Empleado *">
                <select className="hw-input" value={rEmpleadoId} onChange={(e) => elegirEmpleadoHora(e.target.value)}>
                  <option value="">Seleccionar...</option>
                  {empleados.filter((e) => e.activo !== false || e.id === rEmpleadoId).map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
                </select>
              </FieldRow>
              <FieldRow label="Fecha"><input className="hw-input" type="date" value={rFecha} onChange={(e) => cambiarFechaHora(e.target.value)} /></FieldRow>
              <FieldRow label="Hora de entrada"><HoraAMPM value={rEntrada} onChange={setREntrada} /></FieldRow>
              <FieldRow label="Hora de salida"><HoraAMPM value={rSalida} onChange={setRSalida} /></FieldRow>
              <FieldRow label="Descanso (min)"><input className="hw-input" type="number" value={rDescanso} onChange={(e) => setRDescanso(e.target.value)} /></FieldRow>
              <FieldRow label="Tipo de día">
                <select className="hw-input" value={rTipoDia} onChange={(e) => setRTipoDia(e.target.value)}>
                  <option value="normal">Día normal</option>
                  <option value="sabado">Sábado (horas dobles al 200 %)</option>
                  <option value="finde">Domingo o día extra (monto manual)</option>
                  <option value="feriado">Feriado trabajado (monto manual)</option>
                </select>
              </FieldRow>
              {rDiaExtra && (
                <FieldRow label="Monto a pagar (RD$) *"><input className="hw-input" type="number" value={rMontoExtra} onChange={(e) => setRMontoExtra(e.target.value)} placeholder="Ej. 800" /></FieldRow>
              )}
              <FieldRow label="Nota"><input className="hw-input" value={rNota} onChange={(e) => setRNota(e.target.value)} placeholder="Opcional" /></FieldRow>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
              <span style={{ fontSize: 14 }}>
                {empReg && empReg.horaAcordada ? <>Hora acordada: <b>{fmtHora12(empReg.horaAcordada)}</b> · {tardanzaReg > 0 ? <b style={{ color: "#C0392B" }}>Llegó {tardanzaReg} min tarde</b> : "Llegó a tiempo"} · </> : null}
                {esFinSemanaReg ? <b style={{ color: "#E0791C" }}>Es {NOMBRE_DIA[new Date(rFecha + "T12:00:00").getDay()]} · </b> : null}Horas trabajadas: <b>{horasRegistro}</b> {rDiaExtra ? <> · se paga aparte: <b>{fmtRD(n(rMontoExtra))}</b></> : rTipoDia === "sabado" ? <> · <b style={{ color: "#E0791C" }}>se paga como horas dobles (200 %)</b></> : <> · cuenta como <b>{diasReg}</b> día{extraReg > 0 ? <> · <b style={{ color: "#E0791C" }}>{extraReg} h extra (después de las 6:00 PM)</b></> : null}</>}
              </span>
              <button className="hw-btn" onClick={guardarHora}>{editHoraId ? "Actualizar" : "Agregar"}</button>
              {editHoraId && <button className="hw-btn ghost" onClick={limpiarFormHora}>Cancelar</button>}
            </div>
            <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 6 }}>Escriba la hora real en que llegó y la hora en que se fue. Si el empleado está configurado para pagarle solo el tiempo trabajado, el día se calcula en proporción a las horas (horas ÷ jornada); si no, cuenta completo con 6 horas o más. Al pagar puede corregir los días a mano.</div>
          </div>

          <div id="form-ausencia" className="hw-panel" style={{ padding: "12px 14px", marginBottom: 12, scrollMarginTop: 12 }}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>{editAusId ? "Editar ausencia" : "Registrar ausencia (no vino a trabajar)"}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, alignItems: "end" }}>
              <FieldRow label="Empleado *">
                <select className="hw-input" value={aEmpleadoId} onChange={(e) => setAEmpleadoId(e.target.value)}>
                  <option value="">Seleccionar...</option>
                  {empleados.filter((e) => e.activo !== false || e.id === aEmpleadoId).map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
                </select>
              </FieldRow>
              <FieldRow label="Fecha"><input className="hw-input" type="date" value={aFecha} onChange={(e) => setAFecha(e.target.value)} /></FieldRow>
              <FieldRow label="Motivo">
                <select className="hw-input" value={aTipo} onChange={(e) => setATipo(e.target.value)}>{TIPOS_AUSENCIA.map((t) => <option key={t}>{t}</option>)}</select>
              </FieldRow>
              <FieldRow label="Nota"><input className="hw-input" value={aNota} onChange={(e) => setANota(e.target.value)} placeholder="Opcional" /></FieldRow>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", margin: "4px 0 6px" }}>
              {aCert ? (
                <img src={aCert} alt="Certificado médico" style={{ height: 56, borderRadius: 6, border: "1px solid var(--border, #E4E7EC)", cursor: "pointer" }} onClick={() => setVerCert({ titulo: "Certificado médico", foto: aCert })} />
              ) : null}
              <label className="hw-btn ghost small" style={{ cursor: "pointer" }}>
                <Camera size={13} /> {aCert ? "Cambiar certificado" : "Cargar certificado médico"}
                <input type="file" accept="image/*" style={{ display: "none" }} onChange={subirCertificado} />
              </label>
              {aCert && <button className="hw-btn ghost small" onClick={() => setACert("")}>Quitar</button>}
              <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13.5, marginLeft: "auto" }}>
                <input type="checkbox" checked={aSePaga} onChange={(e) => { setAManual(true); setASePaga(e.target.checked); }} />
                Este día se paga
              </label>
              <button className="hw-btn" onClick={guardarAusencia}>{editAusId ? "Actualizar" : "Agregar"}</button>
              {editAusId && <button className="hw-btn ghost" onClick={limpiarFormAusencia}>Cancelar</button>}
            </div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>Enfermedad: se paga solo si entrega el certificado médico (puede cargarlo después editando la ausencia). Vacaciones: se pagan. Permiso, falta sin aviso y otros: no se pagan. Puede cambiar la casilla a mano.</div>
          </div>

          <div className="hw-panel" style={{ marginBottom: 12 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "10px 14px" }}>
              <span style={{ fontSize: 13, color: "var(--muted)" }}>Desde:</span>
              <input className="hw-input" type="date" style={{ width: "auto" }} value={hDesde} onChange={(e) => setHDesde(e.target.value)} />
              <span style={{ fontSize: 13, color: "var(--muted)" }}>Hasta:</span>
              <input className="hw-input" type="date" style={{ width: "auto" }} value={hHasta} onChange={(e) => setHHasta(e.target.value)} />
              <button className="hw-btn ghost small" onClick={() => { setHDesde(lunesActual); setHHasta(sumarDias(lunesActual, 6)); }}>Esta semana</button>
              <button className="hw-btn ghost small" onClick={() => { const l = sumarDias(lunesActual, -7); setHDesde(l); setHHasta(sumarDias(l, 6)); }}>Semana pasada</button>
              <select className="hw-input" style={{ width: "auto", marginLeft: "auto" }} value={hFiltroEmp} onChange={(e) => setHFiltroEmp(e.target.value)}>
                <option value="todos">Todos los empleados</option>
                {empleados.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              </select>
            </div>
            <table className="hw-table">
              <thead><tr><th>Fecha</th><th>Empleado</th><th>Entrada</th><th>Tardanza</th><th>Salida</th><th>Descanso</th><th>Horas</th><th>Días</th><th>Estado</th><th></th></tr></thead>
              <tbody>
                {registrosRango.map((r) => (
                  <tr key={r.id}>
                    <td>{fmtFecha(r.fecha)}{r.diaExtra ? <span className="hw-badge" style={{ marginLeft: 6 }}>{r.tipoDia === "feriado" ? "Feriado" : new Date(r.fecha + "T12:00:00").getDay() === 6 ? "Sábado (horas dobles)" : "Día extra"} · {fmtRD(r.montoExtra)}</span> : null}</td>
                    <td>{r.empleadoNombre}</td>
                    <td>{fmtHora12(r.entrada)}</td>
                    <td>{n(r.tardanzaMin) > 0 ? <span style={{ color: "#C0392B", fontWeight: 600 }}>{r.tardanzaMin} min</span> : "—"}</td>
                    <td>{fmtHora12(r.salida)}</td>
                    <td>{n(r.descansoMin) ? r.descansoMin + " min" : "—"}</td>
                    <td><b>{r.horas}</b></td>
                    <td>{r.diaExtra ? "—" : diasRegistro(r)}</td>
                    <td>{r.pagoId ? <span className="hw-badge green">Pagado</span> : <span className="hw-badge">Pendiente</span>}</td>
                    <td style={{ display: "flex", gap: 6 }}>
                      <button className="hw-btn ghost small" onClick={() => abrirEditarHora(r)}><Edit2 size={13} /></button>
                      <button className="hw-btn ghost small" onClick={() => eliminarHora(r)}><X size={13} /></button>
                    </td>
                  </tr>
                ))}
                {registrosRango.length === 0 && <tr><td colSpan={10} className="hw-empty">No hay horas registradas en estas fechas</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="hw-panel" style={{ marginBottom: 12 }}>
            <div style={{ padding: "10px 14px", fontWeight: 700 }}>Ausencias del {hDesde} al {hHasta}</div>
            <table className="hw-table">
              <thead><tr><th>Fecha</th><th>Empleado</th><th>Motivo</th><th>Certificado</th><th>¿Se paga?</th><th>Nota</th><th></th></tr></thead>
              <tbody>
                {ausenciasRango.map((a) => (
                  <tr key={a.id}>
                    <td>{fmtFecha(a.fecha)}</td>
                    <td>{a.empleadoNombre}</td>
                    <td>{a.tipo}</td>
                    <td>{a.certificado ? <button className="hw-btn ghost small" onClick={() => setVerCert({ titulo: `Certificado de ${a.empleadoNombre} · ${fmtFecha(a.fecha)}`, foto: a.certificado })}>Ver</button> : (a.tipo === "Enfermedad" ? <span style={{ color: "#C0392B" }}>Falta el certificado</span> : "—")}</td>
                    <td>{a.sePaga ? <span className="hw-badge green">Se paga</span> : <span className="hw-badge">Se descuenta</span>}{a.pagoId ? <span style={{ fontSize: 11.5, color: "var(--muted)", marginLeft: 6 }}>ya liquidada</span> : null}</td>
                    <td>{a.nota || "—"}</td>
                    <td style={{ display: "flex", gap: 6 }}>
                      <button className="hw-btn ghost small" onClick={() => abrirEditarAusencia(a)}><Edit2 size={13} /></button>
                      <button className="hw-btn ghost small" onClick={() => eliminarAusencia(a)}><X size={13} /></button>
                    </td>
                  </tr>
                ))}
                {ausenciasRango.length === 0 && <tr><td colSpan={7} className="hw-empty">No hay ausencias registradas en estas fechas</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="hw-panel">
            <div style={{ padding: "10px 14px", fontWeight: 700 }}>Lo que hay que pagar del {hDesde} al {hHasta}</div>
            <table className="hw-table">
              <thead><tr><th>Empleado</th><th>Modalidad</th><th>Horas</th><th>Días</th><th>Tarifa</th><th>A pagar (bruto)</th><th></th></tr></thead>
              <tbody>
                {resumenPorEmpleado.map(({ e, horas, dias, modalidad, monto }) => {
                  const tarifaDia = n(e.pagoDia) > 0 ? n(e.pagoDia) : tarifaDiaDe(e.cargo);
                  const tarifaHora = n(e.salarioHora) > 0 ? n(e.salarioHora) : tarifaDia / 8;
                  return (
                    <tr key={e.id}>
                      <td>{e.nombre}{e.cargo ? <div style={{ fontSize: 11.5, color: "var(--muted)" }}>{e.cargo}</div> : null}</td>
                      <td>{modalidad}</td>
                      <td>{horas}</td>
                      <td>{dias}</td>
                      <td>{modalidad === "Por día" ? money(tarifaDia) + " / día" : modalidad === "Por hora" ? money(tarifaHora) + " / hora" : "—"}</td>
                      <td><b>{modalidad === "Por día" || modalidad === "Por hora" ? money(monto) : "—"}</b></td>
                      <td><button className="hw-btn small" disabled={horas <= 0} onClick={() => abrirNuevoPago(e, { desde: hDesde, hasta: hHasta })}>Pagar</button></td>
                    </tr>
                  );
                })}
                {resumenPorEmpleado.length === 0 && <tr><td colSpan={7} className="hw-empty">Aún no hay empleados pagados por hora o por día</td></tr>}
              </tbody>
            </table>
            {resumenPorEmpleado.length > 0 && <div style={{ padding: "10px 14px", fontSize: 13.5 }}>Total pendiente de pagar (antes de descuentos): <b>{money(totalPendientePagar)}</b></div>}
          </div>
        </div>
      )}

      {vista === "empleados" && (
        <div className="hw-panel">
          <table className="hw-table">
            <thead><tr><th>Cód.</th><th>Nombre</th><th>Depto.</th><th>Cédula</th><th>Salario</th><th>Modalidad</th><th>Préstamo pendiente</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {[...empleados].sort((a, b) => (a.codigo || "").localeCompare(b.codigo || "")).map((e) => (
                <tr key={e.id} style={e.activo === false ? { opacity: 0.55 } : undefined}>
                  <td>{e.codigo || "—"}</td>
                  <td>{e.nombre}{e.cargo ? <div style={{ fontSize: 11.5, color: "var(--muted)" }}>{e.cargo}</div> : null}</td>
                  <td>{e.departamento || "—"}</td>
                  <td>{e.cedula || "—"}</td>
                  <td>{(e.modalidad === "Por día") ? money(e.pagoDia) + " / día" : (e.modalidad === "Por hora") ? money(e.salarioHora) + " / hora" : money(Number(e.sueldo) || (Number(e.salarioMensual) || 0) * 12 / (PERIODOS_POR_ANIO[periodicidadDe(e.modalidad || e.periodicidad)] || 12)) + " / " + ({ Semanal: "semana", Quincenal: "quincena" }[e.modalidad || e.periodicidad] || "mes")}</td>
                  <td>{e.modalidad || e.periodicidad}</td>
                  <td>{Number(e.prestamoSaldo) > 0 ? <b>{money(e.prestamoSaldo)}</b> : "—"}</td>
                  <td>{e.activo === false ? "Inactivo" : "Activo"}</td>
                  <td style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {e.activo !== false && <button className="hw-btn small" onClick={() => abrirNuevoPago(e)}>Pagar</button>}
                    <button className="hw-btn ghost small" onClick={() => setExpEmp(e)}>Expediente</button>
                    {(e.fotoCedula || e.fotoCedulaReverso) && <button className="hw-btn ghost small" onClick={() => setVerCedula(e)}>Ver cédula</button>}
                    <button className="hw-btn ghost small" onClick={() => abrirEditarEmpleado(e)}><Edit2 size={13} /></button>
                    <button className="hw-btn ghost small" onClick={() => alternarActivo(e)}>{e.activo === false ? "Activar" : "Desactivar"}</button>
                    <button className="hw-btn ghost small" onClick={() => eliminarEmpleado(e)}><X size={13} /></button>
                  </td>
                </tr>
              ))}
              {empleados.length === 0 && <tr><td colSpan={9} className="hw-empty">Aún no has registrado ningún empleado</td></tr>}
            </tbody>
          </table>
          {activos.length > 0 && <div style={{ padding: "10px 14px", fontSize: 13, color: "var(--muted)" }}>Si se pagara a todos los activos en un período: {money(nominaPorPeriodo)} (antes de descuentos)</div>}
        </div>
      )}

      {vista === "reporte" && (
        <div>
          <div className="hw-panel" style={{ padding: "12px 14px", marginBottom: 12 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: 13, color: "var(--muted)" }}>Ver por:</span>
              {["Semanal", "Quincenal", "Mensual"].map((t) => (
                <button key={t} className={"hw-btn small " + (repTipo === t ? "" : "ghost")} onClick={() => setRepTipo(t)}>{t === "Semanal" ? "Semana" : t === "Quincenal" ? "Quincena" : "Mes"}</button>
              ))}
              <button className="hw-btn ghost small" onClick={() => moverReporte(-1)}>◀ Anterior</button>
              <b style={{ fontSize: 14.5 }}>{fmtFecha(repRango.desde)} al {fmtFecha(repRango.hasta)}</b>
              <button className="hw-btn ghost small" onClick={() => moverReporte(1)}>Siguiente ▶</button>
              <button className="hw-btn ghost small" onClick={() => setRepRef(hoy)}>Hoy</button>
              <select className="hw-input" style={{ width: "auto", marginLeft: "auto" }} value={repEmp} onChange={(e) => setRepEmp(e.target.value)}>
                <option value="todos">Todos los empleados</option>
                {empleados.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              </select>
            </div>
          </div>

          <div className="hw-panel" style={{ marginBottom: 12, overflowX: "auto" }}>
            <div style={{ padding: "10px 14px", fontWeight: 700 }}>Resumen por empleado</div>
            <table className="hw-table">
              <thead><tr><th>Empleado</th><th>Días</th><th>Horas</th><th>Horas extra</th><th>Horas dobles (sáb)</th><th>Dom/día extra</th><th>Feriados</th><th>Monto días extra</th><th>Ausencias</th><th>Total ganado</th><th>Descuentos</th><th>Neto pagado</th></tr></thead>
              <tbody>
                {repFilas.map((f) => (
                  <tr key={f.e.id}>
                    <td>{f.e.nombre}</td><td>{f.dias}</td><td>{f.horas}</td>
                    <td>{f.horasExtra > 0 ? <b style={{ color: "#E0791C" }}>{f.horasExtra}</b> : "—"}</td>
                    <td>{f.horasDobles > 0 ? <b style={{ color: "#E0791C" }}>{f.horasDobles}</b> : "—"}</td><td>{f.findes || "—"}</td><td>{f.feriados || "—"}</td>
                    <td>{f.montoExtras ? fmtRD(f.montoExtras) : "—"}</td>
                    <td>{f.aus.length || "—"}</td>
                    <td>{fmtRD(f.ganado)}</td><td>{f.descuentos ? fmtRD(f.descuentos) : "—"}</td><td><b>{fmtRD(f.neto)}</b></td>
                  </tr>
                ))}
                {repFilas.length === 0 && <tr><td colSpan={12} className="hw-empty">No hay horas, ausencias ni pagos en este período</td></tr>}
                {repFilas.length > 0 && (
                  <tr style={{ fontWeight: 700 }}>
                    <td>TOTAL</td><td>{r2(repTot.dias)}</td><td>{r2(repTot.horas)}</td><td>{r2(repTot.horasExtra) || "—"}</td><td>{r2(repTot.horasDobles) || "—"}</td><td>{repTot.findes || "—"}</td><td>{repTot.feriados || "—"}</td>
                    <td>{repTot.montoExtras ? fmtRD(repTot.montoExtras) : "—"}</td><td>{repTot.aus || "—"}</td><td>{fmtRD(repTot.ganado)}</td><td>{repTot.descuentos ? fmtRD(repTot.descuentos) : "—"}</td><td>{fmtRD(repTot.neto)}</td>
                  </tr>
                )}
              </tbody>
            </table>
            <div style={{ padding: "8px 14px 12px", fontSize: 12, color: "var(--muted)" }}>Días y horas salen del registro de horas (sin contar los días extra). "Horas extra" son las trabajadas después de las 6:00 PM; "Horas dobles" son las horas trabajadas en sábado. Total ganado, descuentos y neto son los pagos hechos con fecha dentro de este período.</div>
          </div>

          <div className="hw-panel" style={{ marginBottom: 12, overflowX: "auto" }}>
            <div style={{ padding: "10px 14px", fontWeight: 700 }}>Sábados, domingos y feriados trabajados</div>
            <table className="hw-table">
              <thead><tr><th>Fecha</th><th>Empleado</th><th>Tipo</th><th>Entrada</th><th>Salida</th><th>Horas</th><th>Monto</th><th>Estado</th></tr></thead>
              <tbody>
                {repDiasExtra.map(({ r, e }) => (
                  <tr key={r.id}>
                    <td>{fmtFecha(r.fecha)} <span style={{ color: "var(--muted)", fontSize: 12 }}>{NOMBRE_DIA[new Date(r.fecha + "T12:00:00").getDay()]}</span></td>
                    <td>{e.nombre}</td>
                    <td>{r.tipoDia === "feriado" ? <span className="hw-badge" style={{ background: "#FDECEA", color: "#C0392B" }}>Feriado</span> : <span className="hw-badge">Sáb/Dom</span>}</td>
                    <td>{fmtHora12(r.entrada)}</td><td>{fmtHora12(r.salida)}</td><td>{r.horas}</td><td><b>{fmtRD(r.montoExtra)}</b></td>
                    <td>{r.pagoId ? <span className="hw-badge green">Pagado</span> : <span className="hw-badge">Pendiente</span>}</td>
                  </tr>
                ))}
                {repDiasExtra.length === 0 && <tr><td colSpan={8} className="hw-empty">No se trabajó ningún día extra ni feriado en este período</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="hw-panel" style={{ overflowX: "auto" }}>
            <div style={{ padding: "10px 14px", fontWeight: 700 }}>Horas fuera de horario (horas extra)</div>
            <table className="hw-table">
              <thead><tr><th>Fecha</th><th>Empleado</th><th>Entrada</th><th>Salida</th><th>Horas trabajadas</th><th>Motivo</th><th>Horas extra / dobles</th></tr></thead>
              <tbody>
                {repHorasExtra.map(({ r, e, extra, tipo }) => (
                  <tr key={r.id}>
                    <td>{fmtFecha(r.fecha)}</td><td>{e.nombre}</td><td>{fmtHora12(r.entrada)}</td><td>{fmtHora12(r.salida)}</td><td>{r.horas}</td><td>{tipo}</td>
                    <td><b style={{ color: "#E0791C" }}>{extra}</b></td>
                  </tr>
                ))}
                {repHorasExtra.length === 0 && <tr><td colSpan={7} className="hw-empty">No hay horas extra registradas en este período</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {vista === "regalia" && (
        <div className="hw-panel">
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "10px 14px" }}>
            <span style={{ fontSize: 13, color: "var(--muted)" }}>Año:</span>
            <input className="hw-input" type="number" style={{ width: 100 }} value={anioRegalia} onChange={(e) => setAnioRegalia(e.target.value)} />
            <span style={{ fontSize: 12.5, color: "var(--muted)" }}>Estimado: 1/12 del salario ordinario pagado en el año según los pagos registrados aquí. Se paga a más tardar el 20 de diciembre.</span>
          </div>
          <table className="hw-table">
            <thead><tr><th>Empleado</th><th>Salario ordinario pagado en el año</th><th>Regalía pascual</th><th></th></tr></thead>
            <tbody>
              {regalias.map(({ e, devengado, regalia, yaPagada }) => (
                <tr key={e.id}>
                  <td>{e.nombre}</td>
                  <td>{money(devengado)}</td>
                  <td><b>{money(regalia)}</b></td>
                  <td>{yaPagada ? <span className="hw-badge green">Pagada</span> : <button className="hw-btn small" disabled={regalia <= 0} onClick={() => abrirPagoRegalia(e, regalia, anioRegalia)}>Pagar regalía</button>}</td>
                </tr>
              ))}
              {regalias.length === 0 && <tr><td colSpan={4} className="hw-empty">No hay empleados activos</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {expEmp && <ExpedienteEmpleado emp={expEmp} setEmpleados={setEmpleados} onClose={() => setExpEmp(null)} />}

      {/* ===== Formulario de empleado ===== */}
      {openEmp && (
        <div className="hw-modal-overlay">
          <div className="hw-modal pro" style={{ width: "min(1180px, 96vw)", maxWidth: "96vw", maxHeight: "94vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title">{editEmpId ? "Editar empleado" : "Nuevo empleado"}</div><button className="hw-close" onClick={() => setOpenEmp(false)}><X size={18} /></button></div>
            <div className="hw-pro-body">

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(440px, 1fr))", gap: 14, alignItems: "start" }}>
            <div style={{ minWidth: 0 }}>
            <SeccionNomina titulo="Datos del empleado">
              <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
              <div style={grid2}>
                <FieldRow label="Cód. Emp."><input className="hw-input" value={eCodigo} onChange={(e) => setECodigo(e.target.value)} /></FieldRow>
                <FieldRow label="Cédula"><input className="hw-input" value={eCedula} onChange={(e) => setECedula(e.target.value)} /></FieldRow>
              </div>
              <FieldRow label="Nombre completo del empleado *"><input className="hw-input" value={eNombre} onChange={(e) => setENombre(e.target.value)} /></FieldRow>
              <div style={grid2}>
                <FieldRow label="Departamento"><input className="hw-input" value={eDepto} onChange={(e) => setEDepto(e.target.value)} placeholder="Ej: Instalaciones" /></FieldRow>
                <FieldRow label="Cargo">
                  <input className="hw-input" list="cargos-nomina" value={eCargo} onChange={(e) => { const v = e.target.value; setECargo(v); const t = tarifaDiaDe(v); if (t > 0 && (!editEmpId || n(ePagoDia) === 0 || tarifaDiaDe(eCargo) === n(ePagoDia))) setEPagoDia(String(t)); }} placeholder="Técnico, Ayudante de técnico, Colaborador..." />
                  <datalist id="cargos-nomina">{CARGOS_SUGERIDOS.map((c) => <option key={c} value={c} />)}</datalist>
                </FieldRow>
              </div>
              <div style={grid2}>
                <FieldRow label="Teléfono"><input className="hw-input" value={eTelefono} onChange={(e) => setETelefono(e.target.value)} /></FieldRow>
                <FieldRow label="Fecha de ingreso"><input className="hw-input" type="date" value={eIngreso} onChange={(e) => setEIngreso(e.target.value)} /></FieldRow>
              </div>
              </div>
              <div style={{ width: 124, flexShrink: 0, textAlign: "center" }}>
                <label style={{ cursor: "pointer", display: "block" }} title="Subir foto del empleado">
                  {eFotoPerfil ? (
                    <img src={eFotoPerfil} alt="Foto del empleado" style={{ width: 124, height: 150, objectFit: "cover", borderRadius: 10, border: "1px solid var(--line, #E4E7EC)" }} />
                  ) : (
                    <div style={{ width: 124, height: 150, borderRadius: 10, border: "2px dashed #B9BDC7", background: "#F5F7FA", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "var(--muted)", gap: 6 }}>
                      <User size={44} />
                      <span style={{ fontSize: 12 }}>Subir foto</span>
                    </div>
                  )}
                  <input type="file" accept="image/*" style={{ display: "none" }} onChange={subirFotoPerfil} />
                </label>
                {eFotoPerfil && <button type="button" className="hw-btn ghost small" style={{ marginTop: 6 }} onClick={() => setEFotoPerfil("")}>Quitar foto</button>}
              </div>
              </div>
            </SeccionNomina>

            <SeccionNomina titulo="Referencias y contacto de urgencia">
              <div style={grid2}>
                <FieldRow label="Referido por"><input className="hw-input" value={eRefNombre} onChange={(e) => setERefNombre(e.target.value)} placeholder="Nombre de quien lo refiere" /></FieldRow>
                <FieldRow label="Teléfono de quien refiere"><input className="hw-input" value={eRefTel} onChange={(e) => setERefTel(e.target.value)} placeholder="809-000-0000" /></FieldRow>
              </div>
              <div style={grid2}>
                <FieldRow label="En caso de urgencia llamar a"><input className="hw-input" value={eUrgNombre} onChange={(e) => setEUrgNombre(e.target.value)} placeholder="Nombre y parentesco" /></FieldRow>
                <FieldRow label="Teléfono de urgencia"><input className="hw-input" value={eUrgTel} onChange={(e) => setEUrgTel(e.target.value)} placeholder="809-000-0000" /></FieldRow>
              </div>
            </SeccionNomina>

            <SeccionNomina titulo="Foto de la cédula">
              <div style={grid2}>
                {[["Frente", eFotoFrente, setEFotoFrente, "frente"], ["Reverso", eFotoReverso, setEFotoReverso, "reverso"]].map(([titulo, foto, setFoto, lado]) => (
                  <div key={lado} style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 12.5, color: "var(--muted)", marginBottom: 6 }}>{titulo}</div>
                    {foto ? (
                      <img src={foto} alt={"Cédula " + titulo} style={{ width: "100%", maxHeight: 140, objectFit: "contain", borderRadius: 8, border: "1px solid var(--border, #E4E7EC)", background: "#f8f8f8" }} />
                    ) : (
                      <div style={{ height: 90, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 8, border: "1px dashed #B9BDC7", color: "var(--muted)", fontSize: 12.5 }}>Sin foto</div>
                    )}
                    <div style={{ display: "flex", gap: 6, justifyContent: "center", marginTop: 6, flexWrap: "wrap" }}>
                      <label className="hw-btn ghost small" style={{ cursor: "pointer" }}>
                        <Camera size={13} /> {foto ? "Cambiar" : "Subir foto"}
                        <input type="file" accept="image/*" style={{ display: "none" }} onChange={(ev) => subirFotoCedula(ev, lado)} />
                      </label>
                      {foto && <button className="hw-btn ghost small" onClick={() => setFoto("")}>Quitar</button>}
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 6 }}>Puede tomar la foto con la cámara o elegirla de la galería. Se reduce de tamaño automáticamente al guardarla.</div>
            </SeccionNomina>

            </div>
            <div style={{ minWidth: 0 }}>
            <SeccionNomina titulo="Modalidad de pago y salario">
              <FieldRow label="¿Cómo se le paga? *">
                <select className="hw-input" value={eModalidad} onChange={(e) => { const v = e.target.value; setEModalidad(v); if (!editEmpId) setELey(!(v === "Por hora" || v === "Por día")); if ((v === "Por hora" || v === "Por día") && n(ePagoDia) === 0 && tarifaDiaDe(eCargo) > 0) setEPagoDia(String(tarifaDiaDe(eCargo))); }}>
                  {MODALIDADES.map((x) => <option key={x}>{x}</option>)}
                </select>
              </FieldRow>
              {(eEsHora || eEsDia) ? (
                <>
                  <div style={grid2}>
                    <FieldRow label="Pago por día (RD$) *"><input className="hw-input" type="number" value={ePagoDia} onChange={(e) => setEPagoDia(e.target.value)} placeholder="0.00" /></FieldRow>
                    {eEsHora && <FieldRow label="Pago por hora (RD$)"><input className="hw-input" type="number" value={eHora} onChange={(e) => setEHora(e.target.value)} placeholder={horaAutoE ? r2(horaAutoE).toFixed(2) + " (día ÷ 8)" : "auto"} /></FieldRow>}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 6 }}>
                    Por defecto: Técnico RD$ 1,500 · Ayudante de técnico RD$ 1,000 · Colaborador RD$ 1,200 por día (sale solo al escribir el cargo). Puede cambiarlo a mano. {eEsHora ? "Si deja el pago por hora vacío, se calcula como el pago por día ÷ 8." : ""} Las horas se registran en la pestaña <b>Horas</b> (entrada y salida) y se pagan por semana.
                  </div>
                  <div style={grid2}>
                    <FieldRow label="Hora de entrada acordada"><HoraAMPM value={eHoraAcordada} onChange={setEHoraAcordada} /></FieldRow>
                    <FieldRow label="Horas de la jornada"><input className="hw-input" type="number" value={eJornada} onChange={(e) => setEJornada(e.target.value)} placeholder="8" /></FieldRow>
                  </div>
                  <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13.5, margin: "4px 0 8px" }}>
                    <input type="checkbox" style={{ marginTop: 3 }} checked={eProporcional} onChange={(e) => setEProporcional(e.target.checked)} />
                    <span>Pagar solo el tiempo realmente trabajado: si llega tarde o se va antes, se le paga proporcional a las horas que trabajó{eEsDia ? " (horas trabajadas ÷ horas de la jornada)" : ""}.</span>
                  </label>
                  <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{eEsDia ? "Ejemplo: una semana de 6 días" : "Ejemplo: una semana de 44 horas"}</div>
                    <FilaResumen etiqueta="Salario ordinario" valor={calcE.ordinario} />
                    <FilaResumen etiqueta="Sueldo bruto" valor={calcE.bruto} fuerte />
                    <FilaResumen etiqueta="Total ganado" valor={calcE.totalGanado} fuerte />
                  </div>
                </>
              ) : (
                <>
                  <div style={grid2}>
                    <FieldRow label={(eModalidad === "Mensual" ? "Salario mensual" : "Sueldo " + eModalidad.toLowerCase()) + " (RD$) *"}><input className="hw-input" type="number" value={eMensual} onChange={(e) => setEMensual(e.target.value)} placeholder="0.00" /></FieldRow>
                    <FieldRow label="Salario por hora"><input className="hw-input" type="number" value={eHora} onChange={(e) => setEHora(e.target.value)} placeholder={horaAutoE ? r2(horaAutoE).toFixed(2) : "auto"} /></FieldRow>
                  </div>
                  <div style={grid3}>
                    <FieldRow label="Horas ordinarias"><input className="hw-input" type="number" value={eHOrd} onChange={(e) => setEHOrd(e.target.value)} placeholder={String(hOrdAutoE)} /></FieldRow>
                    <FieldRow label="Horas extras (135 %)"><input className="hw-input" type="number" value={eHExt} onChange={(e) => setEHExt(e.target.value)} placeholder="0" /></FieldRow>
                    <FieldRow label="Horas dobles (200 %)"><input className="hw-input" type="number" value={eHDob} onChange={(e) => setEHDob(e.target.value)} placeholder="0" /></FieldRow>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 6 }}>Escriba lo que gana en cada período de pago (por semana, por quincena o por mes). El salario por hora se calcula solo. Las horas son las de un período normal; al registrar cada pago se pueden cambiar.</div>
                  <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>
                    <FilaResumen etiqueta="Salario ordinario" valor={calcE.ordinario} />
                    {calcE.pagoExtras > 0 && <FilaResumen etiqueta="Pago de horas extras" valor={calcE.pagoExtras} />}
                    {calcE.pagoDobles > 0 && <FilaResumen etiqueta="Pago de horas dobles" valor={calcE.pagoDobles} />}
                    <FilaResumen etiqueta="Sueldo bruto" valor={calcE.bruto} fuerte />
                    <FilaResumen etiqueta="Total ganado" valor={calcE.totalGanado} fuerte />
                  </div>
                </>
              )}
            </SeccionNomina>

            <SeccionNomina titulo="Deducciones">
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5, marginBottom: 8 }}>
                <input type="checkbox" checked={eLey} onChange={(e) => setELey(e.target.checked)} />
                Aplicar descuentos de ley (ARS, AFP e ISR)
              </label>
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5, marginBottom: 8 }}>
                <input type="checkbox" checked={eOcultarHoras} onChange={(e) => setEOcultarHoras(e.target.checked)} />
                No mostrar las horas ni la tarifa en el recibo impreso
              </label>
              <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>
                <div style={{ fontWeight: 600, fontSize: 12.5, color: "var(--muted)" }}>Seguros</div>
                <FilaResumen sangria etiqueta="Seguro de salud ARS / SFS (3.04 %)" valor={calcE.ley.sfs} negativo />
                <FilaResumen sangria etiqueta="Seguro de pensión AFP (2.87 %)" valor={calcE.ley.afp} negativo />
                <div style={{ fontWeight: 600, fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>Impuestos</div>
                <FilaResumen sangria etiqueta="ISR (impuesto sobre la renta)" valor={calcE.ley.isr} negativo />
                {cuotaE > 0 && (<><div style={{ fontWeight: 600, fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>Otros descuentos</div><FilaResumen sangria etiqueta="Cuota del préstamo" valor={cuotaE} negativo /></>)}
                <FilaResumen etiqueta="Total deducciones" valor={calcE.totalDesc} negativo fuerte />
              </div>
              <FieldRow label="Otros impuestos fijos por período (opcional)"><input className="hw-input" type="number" value={eOtrosImp} onChange={(e) => setEOtrosImp(e.target.value)} placeholder="0.00" /></FieldRow>
              <div style={{ marginTop: 6, padding: "10px 12px", background: "var(--accent-soft)", borderRadius: 8, fontSize: 15 }}>
                <FilaResumen etiqueta="Neto ganado" valor={calcE.neto} fuerte />
              </div>
              <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 6 }}>Estimado para un período normal. Los montos reales se calculan en cada pago.</div>
            </SeccionNomina>

            <SeccionNomina titulo="Préstamo al empleado">
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5, marginBottom: 8 }}>
                <input type="checkbox" checked={ePrestamo} onChange={(e) => setEPrestamo(e.target.checked)} />
                Este empleado tiene un préstamo (se le descuenta en cada pago)
              </label>
              {ePrestamo && (
                <>
                  <div style={grid3}>
                    <FieldRow label="Monto prestado (RD$)"><input className="hw-input" type="number" value={ePrestMonto} onChange={(e) => setEPrestMonto(e.target.value)} placeholder="0.00" /></FieldRow>
                    <FieldRow label="Cuota por pago (RD$)"><input className="hw-input" type="number" value={ePrestCuota} onChange={(e) => setEPrestCuota(e.target.value)} placeholder="0.00" /></FieldRow>
                    <FieldRow label="Saldo pendiente"><input className="hw-input" type="number" value={ePrestSaldo} onChange={(e) => setEPrestSaldo(e.target.value)} placeholder={ePrestMonto || "0.00"} /></FieldRow>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>Si deja el saldo vacío, empieza igual al monto prestado. En cada pago se descuenta la cuota y el saldo baja solo, hasta llegar a cero.</div>
                </>
              )}
            </SeccionNomina>

            </div>
            </div>
            <button className="hw-btn" style={{ width: "100%", justifyContent: "center", padding: "12px 15px", fontSize: 14, marginTop: 14 }} onClick={guardarEmpleado}>Guardar empleado</button>
            </div>
          </div>
        </div>
      )}

      {/* ===== Formulario de pago ===== */}
      {openPago && (
        <div className="hw-modal-overlay">
          <div className="hw-modal pro" style={{ maxWidth: 640, maxHeight: "94vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title">{editPagoId ? "Editar pago" : "Registrar pago de nómina"}</div><button className="hw-close" onClick={() => setOpenPago(false)}><X size={18} /></button></div>
            <div className="hw-pro-body">
            <SeccionNomina titulo="Empleado y período">
            <FieldRow label="Empleado *">
              <select className="hw-input" value={pEmpleadoId} onChange={(e) => elegirEmpleadoPago(e.target.value)}>
                <option value="">Seleccionar...</option>
                {empleados.filter((e) => e.activo !== false || e.id === pEmpleadoId).map((e) => <option key={e.id} value={e.id}>{(e.codigo ? e.codigo + " · " : "") + e.nombre}</option>)}
              </select>
            </FieldRow>
            <div style={grid2}>
              <FieldRow label="Período que se paga *"><input className="hw-input" value={pPeriodo} onChange={(e) => setPPeriodo(e.target.value)} placeholder="Ej: 1 al 15 de noviembre" /></FieldRow>
              <FieldRow label="Fecha de pago"><input className="hw-input" type="date" value={pFecha} onChange={(e) => setPFecha(e.target.value)} /></FieldRow>
            </div>
            </SeccionNomina>

            <SeccionNomina titulo="Ingresos">
              {pEsMonto ? (
                <FieldRow label="Monto a pagar (RD$) *"><input className="hw-input" type="number" value={pManual} onChange={(e) => setPManual(e.target.value)} /></FieldRow>
              ) : (
                <>
                  <FieldRow label="Modalidad">
                    <select className="hw-input" value={pModalidad} onChange={(e) => setPModalidad(e.target.value)}>{MODALIDADES.map((x) => <option key={x}>{x}</option>)}</select>
                  </FieldRow>
                  {(
                    <div style={{ background: "var(--accent-soft)", borderRadius: 8, padding: "8px 10px", marginBottom: 8 }}>
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <span style={{ fontSize: 13 }}>Del</span>
                        <input className="hw-input" type="date" style={{ width: "auto" }} value={pDesde} onChange={(e) => setPDesde(e.target.value)} />
                        <span style={{ fontSize: 13 }}>al</span>
                        <input className="hw-input" type="date" style={{ width: "auto" }} value={pHasta} onChange={(e) => setPHasta(e.target.value)} />
                        <button className="hw-btn small" onClick={recargarDelRegistro}>{pEsHora || pEsDia ? "Cargar horas y ausencias" : "Cargar ausencias del período"}</button>
                      </div>
                      <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>{pEsHora || pEsDia ? "Toma las horas, los días y las ausencias pagadas (por ejemplo enfermedad con certificado) registrados sin pagar en esas fechas. Puede corregir los números a mano." : "Toma las ausencias sin pago de esas fechas (por ejemplo enfermedad sin certificado) y calcula el descuento. Puede corregirlo a mano."}</div>
                    </div>
                  )}
                  {pEsDia ? (
                    <div style={grid2}>
                      <FieldRow label="Días trabajados"><input className="hw-input" type="number" step="0.5" value={pDias} onChange={(e) => setPDias(e.target.value)} /></FieldRow>
                      <FieldRow label="Pago por día (RD$)"><input className="hw-input" type="number" value={pTarifaDia} onChange={(e) => setPTarifaDia(e.target.value)} /></FieldRow>
                    </div>
                  ) : (
                    <>
                      <div style={grid2}>
                        <FieldRow label="Salario por hora (RD$)"><input className="hw-input" type="number" value={pHora} onChange={(e) => setPHora(e.target.value)} /></FieldRow>
                        <FieldRow label="Horas ordinarias"><input className="hw-input" type="number" value={pHOrd} onChange={(e) => setPHOrd(e.target.value)} /></FieldRow>
                      </div>
                      <div style={grid2}>
                        <FieldRow label="Horas extras (135 %)"><input className="hw-input" type="number" value={pHExt} onChange={(e) => setPHExt(e.target.value)} placeholder="0" /></FieldRow>
                        <FieldRow label="Horas dobles (200 %)"><input className="hw-input" type="number" value={pHDob} onChange={(e) => setPHDob(e.target.value)} placeholder="0" /></FieldRow>
                      </div>
                    </>
                  )}
                </>
              )}
              <FieldRow label={String(pFecha || "").slice(5, 7) === "12" ? "Doble sueldo / regalía diciembre / días extra (RD$)" : "Bonos / días extra / comisión (RD$)"}><input className="hw-input" type="number" value={pBonos} onChange={(e) => setPBonos(e.target.value)} placeholder="0.00" /></FieldRow>
              <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>
                <FilaResumen etiqueta="Salario ordinario" valor={calcP.ordinario} />
                {calcP.pagoExtras > 0 && <FilaResumen etiqueta="Pago de horas extras" valor={calcP.pagoExtras} />}
                {calcP.pagoDobles > 0 && <FilaResumen etiqueta="Pago de horas dobles" valor={calcP.pagoDobles} />}
                <FilaResumen etiqueta="Sueldo bruto" valor={calcP.bruto} fuerte />
                {n(pBonos) > 0 && <FilaResumen etiqueta={String(pFecha || "").slice(5, 7) === "12" ? "Doble sueldo / regalía diciembre" : "Bonos / comisión"} valor={n(pBonos)} />}
                <FilaResumen etiqueta="Total ganado" valor={calcP.totalGanado} fuerte />
              </div>
            </SeccionNomina>

            <SeccionNomina titulo="Deducciones">
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, marginBottom: 8 }}>
                <input type="checkbox" checked={pAuto} onChange={(e) => setPAuto(e.target.checked)} />
                Calcular seguros e ISR automáticamente. Puede corregir los montos a mano.
              </label>
              <div style={{ fontWeight: 600, fontSize: 12.5, color: "var(--muted)" }}>Seguros</div>
              <div style={grid2}>
                <FieldRow label="Seguro de salud ARS / SFS (3.04 %)"><input className="hw-input" type="number" value={pSfs} onChange={(e) => { setPAuto(false); setPSfs(e.target.value); }} placeholder="0.00" /></FieldRow>
                <FieldRow label="Seguro de pensión AFP (2.87 %)"><input className="hw-input" type="number" value={pAfp} onChange={(e) => { setPAuto(false); setPAfp(e.target.value); }} placeholder="0.00" /></FieldRow>
              </div>
              <div style={{ fontWeight: 600, fontSize: 12.5, color: "var(--muted)" }}>Impuestos</div>
              <div style={grid2}>
                <FieldRow label="ISR"><input className="hw-input" type="number" value={pIsr} onChange={(e) => { setPAuto(false); setPIsr(e.target.value); }} placeholder="0.00" /></FieldRow>
                <FieldRow label="Otros impuestos"><input className="hw-input" type="number" value={pOtrosImp} onChange={(e) => setPOtrosImp(e.target.value)} placeholder="0.00" /></FieldRow>
              </div>
              <div style={{ fontWeight: 600, fontSize: 12.5, color: "var(--muted)" }}>Otros descuentos</div>
              <div style={grid3}>
                <FieldRow label="Préstamo (cuota)"><input className="hw-input" type="number" value={pPrestamo} onChange={(e) => setPPrestamo(e.target.value)} placeholder="0.00" /></FieldRow>
                <FieldRow label="Adelantos"><input className="hw-input" type="number" value={pAdelantos} onChange={(e) => setPAdelantos(e.target.value)} placeholder="0.00" /></FieldRow>
                <FieldRow label="Otros"><input className="hw-input" type="number" value={pOtros} onChange={(e) => setPOtros(e.target.value)} placeholder="0.00" /></FieldRow>
              </div>
              {!pEsHora && !pEsDia && !pEsMonto && (
                <FieldRow label={`Descuento por ausencias sin pago (RD$)${n(pDiasAus) ? " · " + pDiasAus + " día(s)" : ""}`}><input className="hw-input" type="number" value={pDescAus} onChange={(e) => setPDescAus(e.target.value)} placeholder="0.00" /></FieldRow>
              )}
              {empPago && n(empPago.prestamoSaldo) > 0 && (
                <div style={{ fontSize: 12.5, color: "var(--muted)", marginBottom: 6 }}>Saldo pendiente del préstamo: <b>{money(empPago.prestamoSaldo)}</b>. Al guardar, la cuota se descuenta del saldo.</div>
              )}
              <FilaResumen etiqueta="Total deducciones" valor={calcP.totalDesc} negativo fuerte />
            </SeccionNomina>

            <SeccionNomina titulo="Forma de pago">
            <FieldRow label="Método de pago">
              <select className="hw-input" value={pMetodo} onChange={(e) => setPMetodo(e.target.value)}><option>Efectivo</option><option>Transferencia</option></select>
            </FieldRow>
            {pMetodo === "Transferencia" && (
              <div style={{ fontSize: 12.5, color: "var(--muted)", margin: "2px 0 8px" }}>El neto se debitará automáticamente de tu cuenta bancaria predeterminada al guardar.</div>
            )}
            <FieldRow label="Nota (opcional)"><input className="hw-input" value={pNota} onChange={(e) => setPNota(e.target.value)} /></FieldRow>
            </SeccionNomina>
            <div className="hw-total-box"><span className="lbl">Neto a pagar</span><span className="val">{money(Math.max(calcP.neto, 0))}</span></div>
            <button className="hw-btn" style={{ width: "100%", justifyContent: "center", padding: "12px 15px", fontSize: 14 }} onClick={guardarPago}>Guardar pago</button>
            </div>
          </div>
        </div>
      )}

      {verCert && (
        <div className="hw-modal-overlay" onClick={() => setVerCert(null)}>
          <div className="hw-modal" style={{ maxWidth: 560, maxHeight: "94vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title">{verCert.titulo}</div><button className="hw-close" onClick={() => setVerCert(null)}><X size={18} /></button></div>
            <img src={verCert.foto} alt="Certificado" style={{ width: "100%", borderRadius: 8, border: "1px solid var(--border, #E4E7EC)" }} />
            <a className="hw-btn ghost small" style={{ marginTop: 8, display: "inline-flex" }} href={verCert.foto} download="Certificado-medico.jpg"><Download size={13} /> Descargar</a>
          </div>
        </div>
      )}

      {verCedula && (
        <div className="hw-modal-overlay" onClick={() => setVerCedula(null)}>
          <div className="hw-modal" style={{ maxWidth: 560, maxHeight: "94vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title">Cédula de {verCedula.nombre}</div><button className="hw-close" onClick={() => setVerCedula(null)}><X size={18} /></button></div>
            {[["Frente", verCedula.fotoCedula], ["Reverso", verCedula.fotoCedulaReverso]].map(([titulo, foto]) => foto ? (
              <div key={titulo} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 4 }}>{titulo}</div>
                <img src={foto} alt={"Cédula " + titulo} style={{ width: "100%", borderRadius: 8, border: "1px solid var(--border, #E4E7EC)" }} />
                <a className="hw-btn ghost small" style={{ marginTop: 6, display: "inline-flex" }} href={foto} download={`Cedula-${titulo}-${(verCedula.nombre || "").replace(/\s+/g, "-")}.jpg`}><Download size={13} /> Descargar</a>
              </div>
            ) : null)}
          </div>
        </div>
      )}

      {recibo && (
        <div className="hw-modal-overlay" onClick={() => setRecibo(null)}>
          <div className="hw-modal" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className="hw-modal-head"><div className="hw-modal-title">Recibo de pago</div><button className="hw-close" onClick={() => setRecibo(null)}><X size={18} /></button></div>
            <div style={{ fontSize: 14, lineHeight: 1.7, marginBottom: 12 }}>
              <div><b>{recibo.empleadoNombre}</b></div>
              <div>Período: {fmtTexto(recibo.periodo)}</div>
              <div>Neto ganado: <b>{money(recibo.neto)}</b></div>
            </div>
            <button className="hw-btn" style={{ width: "100%", justifyContent: "center" }} onClick={() => compartirRecibo(recibo)}><Share2 size={15} /> Compartir PDF</button>
            <button className="hw-btn ghost" style={{ width: "100%", justifyContent: "center", marginTop: 8 }} onClick={() => descargarRecibo(recibo)}><Download size={15} /> Guardar PDF</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- PONCHE: el empleado marca su entrada y salida desde el celular; el administrador lo controla en Nómina ----------
const ZONA_RD = "America/Santo_Domingo";
const horaTs12 = (ts) => (ts ? new Date(ts).toLocaleTimeString("en-US", { timeZone: ZONA_RD, hour: "numeric", minute: "2-digit", hour12: true }) : "—");
const horaTs24 = (ts) => new Date(ts).toLocaleTimeString("en-GB", { timeZone: ZONA_RD, hour: "2-digit", minute: "2-digit", hour12: false });
const fechaHoyRD = () => new Date().toLocaleDateString("en-CA", { timeZone: ZONA_RD });
// Pide la ubicación del celular (solo para que el administrador la vea). Si no la dan, igual se marca.
function pedirUbicacion() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) { resolve(null); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  });
}

function PonchePublico() {
  const [lista, setLista] = useState(null);
  const [empId, setEmpId] = useState("");
  const [pin, setPin] = useState("");
  const [info, setInfo] = useState(null);
  const [msg, setMsg] = useState("");
  const [msgOk, setMsgOk] = useState(true);
  const [detalle, setDetalle] = useState("");
  const [huella, setHuella] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [reloj, setReloj] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setReloj(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  function cargarLista() {
    supabase.rpc("ponche_lista").then(({ data, error }) => {
      if (error) { setMsg("No se pudo cargar la lista. Revisa tu internet e inténtalo otra vez."); setMsgOk(false); setLista([]); }
      else setLista(data || []);
    });
  }
  useEffect(() => { cargarLista(); }, []);

  const empleado = (lista || []).find((e) => e.id === empId);
  function volver() { setEmpId(""); setPin(""); setInfo(null); setMsg(""); setDetalle(""); setHuella(false); cargarLista(); }
  // Al tocar el nombre se muestra una huella animada (solo decorativa) y luego se pide el PIN
  function elegirEmpleado(id) {
    setEmpId(id); setMsg(""); setDetalle(""); setHuella(true);
    setTimeout(() => setHuella(false), 1800);
  }

  async function llamar(accion) {
    setOcupado(true); setMsg(""); setDetalle("");
    let ub = null;
    if (accion !== "estado") ub = await pedirUbicacion();
    const { data, error } = await supabase.rpc("ponche_marcar", { p_empleado: empId, p_pin: pin, p_accion: accion, p_lat: ub ? ub.lat : null, p_lng: ub ? ub.lng : null });
    setOcupado(false);
    if (error || !data) { setMsg("No se pudo conectar. Revisa tu internet e inténtalo otra vez."); setMsgOk(false); return; }
    if (accion === "estado") {
      if (!data.ok) { setMsg(data.mensaje); setMsgOk(false); return; }
      setInfo(data); setMsg(data.estado === "no_laboral" ? data.mensaje : ""); setMsgOk(true);
      return;
    }
    setMsg(data.mensaje || ""); setDetalle(data.detalle || ""); setMsgOk(!!data.ok);
    if (data.estado) setInfo((prev) => ({ ...(prev || {}), ...data }));
    if (data.ok && accion === "salida") setTimeout(volver, 9000);
  }

  // Hora de República Dominicana en minutos (para el saludo y la barra de la jornada)
  const partesRD = new Intl.DateTimeFormat("en-US", { timeZone: ZONA_RD, hour: "numeric", minute: "numeric", hour12: false, weekday: "short" }).formatToParts(reloj);
  const minRD = (parseInt((partesRD.find((x) => x.type === "hour") || {}).value, 10) % 24) * 60 + parseInt((partesRD.find((x) => x.type === "minute") || {}).value, 10);
  const diaRD = (partesRD.find((x) => x.type === "weekday") || {}).value;
  const saludo = minRD < 720 ? "Buenos días, equipo" : minRD < 1080 ? "Buenas tardes, equipo" : "Buenas noches, equipo";
  const jIni = 540, jFin = diaRD === "Sat" ? 720 : 1080;
  const durTxt = (m) => { const h = Math.floor(m / 60), r = m % 60; return (h ? h + " h " : "") + (r || !h ? r + " min" : "").trim(); };
  const mostrarJornada = diaRD !== "Sun";
  const pctJornada = minRD <= jIni ? 0 : minRD >= jFin ? 100 : Math.round(((minRD - jIni) / (jFin - jIni)) * 100);
  const textoJornada = minRD < jIni ? "Faltan " + durTxt(jIni - minRD) + " para iniciar" : minRD < jFin ? "Jornada en curso · faltan " + durTxt(jFin - minRD) : "Jornada terminada";
  const COLORES_PN = ["#FCD34D", "#A5B4FC", "#F9A8D4", "#6EE7B7", "#FDBA74", "#7DD3FC", "#C4B5FD", "#FCA5A5"];
  const iniciales = (n) => {
    const pal = String(n || "").replace(/\(.*?\)/g, " ").split(/[\s.]+/).filter((w) => w && !["DE", "LA", "DEL", "ING", "LOS"].includes(w.toUpperCase()));
    return ((pal[0] || "?")[0] + (pal[1] ? pal[1][0] : "")).toUpperCase();
  };
  const hayEstado = (lista || []).some((e) => e.estado);
  const presentes = (lista || []).filter((e) => e.estado === "presente" || e.estado === "salio").length;

  const fondo = { minHeight: "100vh", background: "linear-gradient(160deg,#0B1B33,#16345E)", color: "#fff", display: "flex", flexDirection: "column", alignItems: "center", padding: "24px 16px", fontFamily: "system-ui, sans-serif", position: "relative", overflow: "hidden" };
  const caja = { width: "100%", maxWidth: 420, background: "rgba(255,255,255,0.08)", borderRadius: 16, padding: 18, boxShadow: "0 8px 30px rgba(0,0,0,0.25)", position: "relative", zIndex: 1 };
  const boton = (color) => ({ width: "100%", padding: "18px 12px", fontSize: 20, fontWeight: 800, border: "none", borderRadius: 14, color: "#fff", background: color, cursor: "pointer", opacity: ocupado ? 0.6 : 1 });
  const hora = reloj.toLocaleTimeString("en-US", { timeZone: ZONA_RD, hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true });
  const fecha = reloj.toLocaleDateString("es-DO", { timeZone: ZONA_RD, weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });

  return (
    <div style={fondo}>
      <style>{`
        @import url("https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600&display=swap");
        @keyframes pnEntrar { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes pnPulso { 0% { transform: scale(1); opacity: 0.9; } 50% { transform: scale(1.07); opacity: 1; } 100% { transform: scale(1); opacity: 0.9; } }
        @keyframes pnBarrido { 0% { top: 4%; } 50% { top: 92%; } 100% { top: 4%; } }
        @property --pnAng { syntax: "<angle>"; initial-value: 0deg; inherits: false; }
        @keyframes pnGira { to { --pnAng: 360deg; } }
        @keyframes pnLatido { 0%, 100% { box-shadow: 0 6px 16px rgba(0,0,0,0.22), 0 0 6px var(--cs); } 50% { box-shadow: 0 6px 16px rgba(0,0,0,0.22), 0 0 22px 3px var(--cs); } }
        @keyframes pnAro { 0% { transform: scale(1); opacity: 0.7; } 100% { transform: scale(1.8); opacity: 0; } }
        @keyframes pnFlota { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-14px); } }
        .pn-orbe { position: absolute; border-radius: 50%; background: #2A5BD7; opacity: 0.22; animation: pnFlota 7s ease-in-out infinite; pointer-events: none; z-index: 0; }
        .pn-logo { position: relative; width: 58px; height: 58px; border-radius: 50%; background: #1D4ED8; display: flex; align-items: center; justify-content: center; margin: 0 auto 10px; box-shadow: 0 0 18px rgba(96,165,250,0.5); }
        .pn-logo::before { content: ""; position: absolute; inset: 0; border-radius: 50%; border: 2px solid #60A5FA; animation: pnAro 2.2s ease-out infinite; }
        .pn-nombre { position: relative; display: flex; align-items: center; gap: 12px; width: 100%; text-align: left; padding: 11px 14px; margin-bottom: 12px; font-size: 16px; font-weight: 600; color: #fff; background: rgba(255,255,255,0.1); border: 1px solid var(--c); border-radius: 14px; cursor: pointer; opacity: 0; animation: pnEntrar 0.5s ease-out forwards, pnLatido 2.8s ease-in-out 0.6s infinite; transition: transform 0.18s ease, background 0.18s ease; }
        .pn-nombre::before { content: ""; position: absolute; inset: -1px; border-radius: 14px; padding: 3px; background: conic-gradient(from var(--pnAng), transparent 0%, transparent 55%, var(--c) 80%, #fff 90%, transparent 100%); -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); mask-composite: exclude; animation: pnGira 3.2s linear infinite; pointer-events: none; }
        .pn-av { width: 38px; height: 38px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 800; color: #0B1B33; flex: none; }
        .pn-est { margin-left: auto; font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 10px; white-space: nowrap; flex: none; }
        .pn-nombre:hover { transform: translateY(-2px); background: rgba(255,255,255,0.17); }
        .pn-nombre:active { transform: scale(0.98); }
        .pn-huella-caja { position: relative; width: 130px; height: 130px; margin: 0 auto; display: flex; align-items: center; justify-content: center; border-radius: 50%; background: rgba(255,255,255,0.1); box-shadow: 0 0 0 6px rgba(255,255,255,0.08), 0 10px 26px rgba(0,0,0,0.3); overflow: hidden; animation: pnPulso 1.2s ease-in-out infinite; }
        .pn-huella-barra { position: absolute; left: 12%; right: 12%; height: 3px; border-radius: 2px; background: #7FE0A8; box-shadow: 0 0 12px #7FE0A8; animation: pnBarrido 1.2s ease-in-out infinite; }
      `}</style>
      <div className="pn-orbe" style={{ width: 170, height: 170, top: -50, right: -50 }} />
      <div className="pn-orbe" style={{ width: 100, height: 100, top: 360, left: -35, animationDelay: "2s" }} />
      <div className="pn-orbe" style={{ width: 130, height: 130, bottom: 40, right: -40, animationDelay: "4s" }} />
      <div style={{ position: "relative", zIndex: 1, textAlign: "center", width: "100%" }}>
        <div className="pn-logo">
          <svg width="32" height="32" viewBox="0 0 64 64" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
            <path d="M32 8c-9 0-16 7-16 16v6" /><path d="M32 8c9 0 16 7 16 16v4c0 4 1 8 3 11" /><path d="M32 15c-5 0-9 4-9 9v8c0 6-2 10-5 14" /><path d="M32 15c5 0 9 4 9 9v7c0 7 2 12 5 17" /><path d="M32 22c-2 0-3 1-3 3v8c0 8-3 14-7 19" /><path d="M32 22c2 0 3 1 3 3v6c0 9 2 15 5 22" />
          </svg>
        </div>
        <div style={{ display: "inline-block", fontSize: 15, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", paddingBottom: 5, borderBottom: "3px solid #60A5FA" }}>Ingeniería &amp; Tecnología Henríquez</div>
        <div style={{ fontFamily: "'Dancing Script','Segoe Script',cursive", fontSize: 24, fontWeight: 600, marginTop: 6, color: "#E6EFFF", lineHeight: 1.1 }}>Tecnological professional</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "2px auto 0", maxWidth: 300 }}>
          <div style={{ flex: 1, height: 1, background: "#8AA0C8" }} />
          <span style={{ fontSize: 12, letterSpacing: 0.5, color: "#B9C8E6" }}>RNC: 132-450345</span>
          <div style={{ flex: 1, height: 1, background: "#8AA0C8" }} />
        </div>
        <div style={{ fontSize: 16, marginTop: 10, color: "#93C5FD", fontWeight: 600 }}>{saludo}</div>
        <div style={{ fontSize: 40, fontWeight: 800, marginTop: 2 }}>{hora}</div>
        <div style={{ fontSize: 14, opacity: 0.85, marginBottom: 12, textTransform: "capitalize" }}>{fecha}</div>
        {mostrarJornada && (
          <div style={{ width: "100%", maxWidth: 420, margin: "0 auto 16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, opacity: 0.8 }}><span>9:00 AM</span><span>Jornada de hoy</span><span>{diaRD === "Sat" ? "12:00 PM" : "6:00 PM"}</span></div>
            <div style={{ height: 7, borderRadius: 4, background: "rgba(255,255,255,0.14)", marginTop: 4, overflow: "hidden" }}><div style={{ width: pctJornada + "%", height: 7, borderRadius: 4, background: "#34D399", transition: "width 1s ease" }} /></div>
            <div style={{ fontSize: 12, marginTop: 5, color: "#93C5FD" }}>{textoJornada}</div>
          </div>
        )}
      </div>
      <div style={caja}>
        {!empId && (
          <>
            <div style={{ fontWeight: 700, marginBottom: 12, fontSize: 16, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}><span>¿Quién eres?</span>{hayEstado && <span style={{ fontSize: 12, fontWeight: 600, opacity: 0.85 }}>{presentes} de {(lista || []).length} presentes</span>}</div>
            {lista === null && <div>Cargando...</div>}
            {lista && lista.length === 0 && <div>No hay empleados disponibles.</div>}
            {(lista || []).map((e, i) => {
              const col = COLORES_PN[i % COLORES_PN.length];
              const est = e.estado === "presente" ? { t: "Presente", bg: "#14532D", c: "#BBF7D0" } : e.estado === "salio" ? { t: "Ya salió", bg: "#4B3A0E", c: "#FDE68A" } : e.estado ? { t: "Sin marcar", bg: "rgba(255,255,255,0.16)", c: "#DBE6FB" } : null;
              return (
                <button key={e.id} onClick={() => elegirEmpleado(e.id)} className="pn-nombre" style={{ "--c": col, "--cs": col + "99", animationDelay: (i * 110) + "ms, " + (600 + i * 110) + "ms" }}>
                  <span className="pn-av" style={{ background: col }}>{iniciales(e.nombre)}</span>
                  <span style={{ lineHeight: 1.2 }}>{e.nombre}</span>
                  {est && <span className="pn-est" style={{ background: est.bg, color: est.c }}>{est.t}</span>}
                </button>
              );
            })}
          </>
        )}
        {empId && !info && huella && (
          <div style={{ textAlign: "center", padding: "10px 0 6px" }}>
            <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 14 }}>{empleado ? empleado.nombre : ""}</div>
            <div className="pn-huella-caja">
              <svg width="120" height="120" viewBox="0 0 64 64" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                <path d="M32 8c-9 0-16 7-16 16v6" />
                <path d="M32 8c9 0 16 7 16 16v4c0 4 1 8 3 11" />
                <path d="M32 15c-5 0-9 4-9 9v8c0 6-2 10-5 14" />
                <path d="M32 15c5 0 9 4 9 9v7c0 7 2 12 5 17" />
                <path d="M32 22c-2 0-3 1-3 3v8c0 8-3 14-7 19" />
                <path d="M32 22c2 0 3 1 3 3v6c0 9 2 15 5 22" />
                <path d="M32 31v8c0 6-1 11-3 16" />
              </svg>
              <div className="pn-huella-barra" />
            </div>
            <div style={{ fontSize: 14, opacity: 0.85, marginTop: 12 }}>Un momento…</div>
          </div>
        )}
        {empId && !info && !huella && (
          <>
            <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 4 }}>{empleado ? empleado.nombre : ""}</div>
            <div style={{ fontSize: 14, opacity: 0.85, marginBottom: 10 }}>Escribe tu PIN de 4 números</div>
            <input type="password" inputMode="numeric" maxLength={4} autoFocus value={pin} data-sin-mayuscula onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} style={{ width: "100%", boxSizing: "border-box", fontSize: 30, letterSpacing: 12, textAlign: "center", padding: 12, borderRadius: 12, border: "none", marginBottom: 12, color: "#0B1220" }} />
            <button disabled={ocupado || pin.length !== 4} onClick={() => llamar("estado")} style={{ ...boton("#2E7D32"), opacity: ocupado || pin.length !== 4 ? 0.5 : 1 }}>Continuar</button>
            <button onClick={volver} style={{ width: "100%", marginTop: 10, background: "none", border: "none", color: "#fff", opacity: 0.8, fontSize: 14, cursor: "pointer" }}>← No soy yo</button>
          </>
        )}
        {empId && info && (
          <>
            <div style={{ fontWeight: 800, fontSize: 20, marginBottom: 6 }}>{info.nombre}</div>
            {info.entrada && <div style={{ fontSize: 15, marginBottom: 4 }}>Entrada: <b>{info.entrada}</b></div>}
            {info.salida && <div style={{ fontSize: 15, marginBottom: 10 }}>Salida: <b>{info.salida}</b></div>}
            {info.estado === "sin_entrada" && <button disabled={ocupado} onClick={() => llamar("entrada")} style={boton("#2E7D32")}>{ocupado ? "Marcando..." : "MARCAR ENTRADA"}</button>}
            {info.estado === "trabajando" && <button disabled={ocupado} onClick={() => llamar("salida")} style={boton("#C0392B")}>{ocupado ? "Marcando..." : "MARCAR SALIDA"}</button>}
            {info.estado === "completo" && <div style={{ fontSize: 16, fontWeight: 700, marginTop: 6 }}>Tu día está completo. ¡Buen descanso!</div>}
            <button onClick={volver} style={{ width: "100%", marginTop: 14, background: "none", border: "none", color: "#fff", opacity: 0.8, fontSize: 14, cursor: "pointer" }}>Salir</button>
          </>
        )}
        {msg && (
          <div style={{ marginTop: 14, padding: "12px 14px", borderRadius: 12, textAlign: detalle ? "center" : "left", background: msgOk ? "rgba(46,125,50,0.35)" : "rgba(192,57,43,0.4)" }}>
            <div style={{ fontSize: detalle ? 18 : 15, fontWeight: 700, lineHeight: 1.35 }}>{msg}</div>
            {detalle && <div style={{ fontSize: 13.5, opacity: 0.92, marginTop: 6 }}>{detalle}</div>}
          </div>
        )}
      </div>
      <div style={{ fontSize: 12, opacity: 0.6, marginTop: 14, textAlign: "center", maxWidth: 380 }}>La hora la toma el sistema. Se guarda también tu ubicación al marcar.</div>
      <div style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 420, textAlign: "center", marginTop: 22, paddingTop: 14, borderTop: "1px solid rgba(255,255,255,0.18)" }}>
        <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: 2, color: "#93C5FD" }}>HENRIQUEZ SYSTEMS SUITE</div>
        <div style={{ fontSize: 12, color: "#B9C8E6", marginTop: 3 }}>Sistema de Facturación &amp; Gestión</div>
      </div>
    </div>
  );
}

function PonchePanel({ empleados, registroHoras, setRegistroHoras, recargarHoras }) {
  const [ponches, setPonches] = useState([]);
  const [conPin, setConPin] = useState([]);
  const [feriados, setFeriados] = useState([]);
  const [pins, setPins] = useState({});
  const [salidaManual, setSalidaManual] = useState({});
  const [fFecha, setFFecha] = useState("");
  const [fNombre, setFNombre] = useState("");
  const [cargando, setCargando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const enlace = window.location.origin + "/ponche";
  const hoyRD = fechaHoyRD();

  async function cargar() {
    setCargando(true);
    const [a, b, c] = await Promise.all([
      supabase.from("ponches").select("*").order("fecha", { ascending: false }).order("creado_en", { ascending: false }).limit(150),
      supabase.rpc("ponche_empleados_con_pin"),
      supabase.from("feriados").select("*").order("fecha", { ascending: true }),
    ]);
    setCargando(false);
    if (a.error || c.error) { alert("No se pudo leer el ponche. ¿Ya ejecutaste el SQL crear-ponche.sql en Supabase?\n\n" + ((a.error || c.error).message)); return; }
    setPonches(a.data || []); setConPin(b.data || []); setFeriados(c.data || []);
    if (recargarHoras) recargarHoras();
  }
  useEffect(() => {
    cargar();
    const t = setInterval(cargar, 60000);
    return () => clearInterval(t);
  }, []);

  async function copiar() {
    try { await navigator.clipboard.writeText(enlace); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch (_) { window.prompt("Copia este enlace:", enlace); }
  }
  async function asignarPin(emp) {
    const pin = (pins[emp.id] || "").trim();
    if (!/^\d{4}$/.test(pin)) { alert("El PIN debe tener exactamente 4 números."); return; }
    const { data, error } = await supabase.rpc("fijar_pin_ponche", { p_empleado: emp.id, p_pin: pin });
    if (error || !data || !data.ok) { alert("No se pudo guardar el PIN: " + (error ? error.message : (data && data.mensaje) || "error")); return; }
    setPins({ ...pins, [emp.id]: "" });
    alert(`PIN de ${emp.nombre} guardado. Dáselo en privado; por seguridad no se puede volver a ver, solo cambiar.`);
    cargar();
  }
  async function aprobarExtra(p) {
    const lista = (recargarHoras ? await recargarHoras() : null) || registroHoras;
    const reg = lista.find((r) => r.id === p.registro_id);
    if (!reg) { alert("No encontré el registro de horas de este ponche."); return; }
    if (reg.pagoId) { alert("Esas horas ya fueron pagadas. Elimina primero el pago si necesitas cambiarlas."); return; }
    if (!p.salida_real) return;
    const horas = horasEntre(reg.entrada, p.salida_real, reg.descansoMin);
    setRegistroHoras(lista.map((r) => (r.id === reg.id ? { ...r, salida: p.salida_real, horas } : r)));
    await supabase.from("ponches").update({ extra_aprobada: true }).eq("id", p.id);
    cargar();
  }
  async function descartarExtra(p) {
    if (!window.confirm("¿Descartar estas horas extra? No se le pagarán.")) return;
    await supabase.from("ponches").update({ extra_min: 0 }).eq("id", p.id);
    cargar();
  }
  async function cerrarManual(p) {
    const hora = salidaManual[p.id];
    if (!hora) { alert("Escribe la hora de salida."); return; }
    const emp = empleados.find((e) => e.id === p.empleado_id);
    const lista = (recargarHoras ? await recargarHoras() : null) || registroHoras;
    const entReal = horaTs24(p.entrada_ts);
    const entrada = minutosDe(entReal) <= 550 ? "09:00" : entReal;
    const sab = tipoDiaPorFecha(p.fecha) === "sabado";
    const descanso = sab ? 0 : 60;
    const horas = horasEntre(entrada, hora, descanso);
    if (horas <= 0) { alert("Las horas dan cero. Revisa la hora de salida."); return; }
    const reg = { id: uid(), empleadoId: p.empleado_id, empleadoNombre: p.empleado_nombre, fecha: p.fecha, entrada, salida: hora, descansoMin: descanso, horas, tardanzaMin: Number(p.tardanza_min) || 0, diasPago: sab ? 0 : diasDelRegistro(horas, emp), diaExtra: false, tipoDia: sab ? "sabado" : "", montoExtra: 0, nota: "Ponche cerrado por el administrador", pagoId: "", creadoEn: new Date().toISOString() };
    setRegistroHoras([...lista, reg]);
    await supabase.from("ponches").update({ salida_ts: `${p.fecha}T${hora}:00-04:00`, registro_id: reg.id }).eq("id", p.id);
    cargar();
  }
  async function agregarFeriado() {
    if (!fFecha || !fNombre.trim()) { alert("Escribe la fecha y el nombre del feriado."); return; }
    const { error } = await supabase.from("feriados").insert({ id: uid(), fecha: fFecha, nombre: fNombre.trim() });
    if (error) { alert("No se pudo guardar: " + error.message); return; }
    setFFecha(""); setFNombre(""); cargar();
  }
  async function quitarFeriado(f) {
    if (!window.confirm(`¿Quitar el feriado "${f.nombre}"?`)) return;
    await supabase.from("feriados").delete().eq("id", f.id);
    cargar();
  }

  const activos = empleados.filter((e) => e.activo !== false);
  // Sin salida: de días anteriores, o de hoy cuando ya pasó la hora oficial de salida (6:00 PM, o 12:00 PM el sábado)
  const minAhoraRD = minutosDe(horaTs24(new Date().toISOString()));
  const sinSalida = (p) => !p.salida_ts && (p.fecha < hoyRD || (p.fecha === hoyRD && minAhoraRD >= (tipoDiaPorFecha(p.fecha) === "sabado" ? 720 : 1080)));
  const pendientes = ponches.filter((p) => (p.extra_min > 0 && !p.extra_aprobada) || sinSalida(p));
  const fila = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "9px 14px", borderTop: "1px solid var(--line)", fontSize: 13.5 };
  const mapa = (lat, lng) => (lat != null && lng != null ? <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer" style={{ marginLeft: 6 }}>ver mapa</a> : null);

  return (
    <div>
      <div className="hw-panel" style={{ marginBottom: 14, padding: 14 }}>
        <div style={{ fontWeight: 700, marginBottom: 6 }}>Enlace de ponche para los empleados</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <input className="hw-input" readOnly value={enlace} style={{ flex: 1, minWidth: 220 }} data-sin-mayuscula onFocus={(e) => e.target.select()} />
          <button className="hw-btn small" onClick={copiar}>{copiado ? "¡Copiado!" : "Copiar enlace"}</button>
          <button className="hw-btn small ghost" onClick={cargar}>{cargando ? "Actualizando..." : "Actualizar"}</button>
        </div>
        <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 8 }}>
          Mándalo por WhatsApp. Cada empleado lo abre, escoge su nombre, escribe su PIN y marca. Lunes a viernes de 9:00 AM a 6:00 PM (1 hora de descanso sin pago) y sábados de 9:00 AM a 12:00 PM. Domingos y feriados no se puede marcar.
        </div>
      </div>

      {pendientes.length > 0 && (
        <div className="hw-panel" style={{ marginBottom: 14, padding: 0, border: "2px solid #E0A526" }}>
          <div style={{ padding: "12px 14px", fontWeight: 700, background: "#FFF7E0" }}>Pendientes que necesitan tu atención ({pendientes.length})</div>
          {pendientes.map((p) => (
            <div key={p.id} style={fila}>
              <span><b>{p.empleado_nombre}</b> · {fmtFecha(p.fecha)} · entrada {horaTs12(p.entrada_ts)}</span>
              {p.extra_min > 0 && !p.extra_aprobada ? (
                <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <span className="hw-badge">{p.extra_min} min extra (salió {fmtHora12(p.salida_real)})</span>
                  <button className="hw-btn small" onClick={() => aprobarExtra(p)}>Aprobar y pagar</button>
                  <button className="hw-btn small ghost" onClick={() => descartarExtra(p)}>Descartar</button>
                </span>
              ) : (
                <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <span className="hw-badge" style={{ background: "#FDECEA", color: "#C0392B" }}>Sin salida</span>
                  <input type="time" className="hw-input" style={{ width: "auto" }} value={salidaManual[p.id] || ""} onChange={(e) => setSalidaManual({ ...salidaManual, [p.id]: e.target.value })} />
                  <button className="hw-btn small" onClick={() => cerrarManual(p)}>Registrar salida</button>
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="hw-panel" style={{ marginBottom: 14, padding: 0 }}>
        <div style={{ padding: "12px 14px", fontWeight: 700 }}>Ponches recientes</div>
        {ponches.length === 0 && <div style={{ ...fila, color: "var(--muted)" }}>Todavía nadie ha marcado.</div>}
        {ponches.slice(0, 60).map((p) => (
          <div key={p.id} style={fila}>
            <span><b>{p.empleado_nombre}</b> · {fmtFecha(p.fecha)}</span>
            <span>
              Entrada <b>{horaTs12(p.entrada_ts)}</b>{mapa(p.entrada_lat, p.entrada_lng)}
              {" · "}Salida <b>{p.salida_ts ? horaTs12(p.salida_ts) : p.fecha === hoyRD ? "trabajando..." : "—"}</b>{mapa(p.salida_lat, p.salida_lng)}
              {p.tardanza_min > 0 && <span className="hw-badge" style={{ marginLeft: 6, background: "#FDECEA", color: "#C0392B" }}>Tarde {p.tardanza_min} min</span>}
              {p.salida_anticipada && <span className="hw-badge" style={{ marginLeft: 6 }}>Salió antes</span>}
              {p.extra_aprobada && <span className="hw-badge" style={{ marginLeft: 6 }}>Extra aprobada</span>}
            </span>
          </div>
        ))}
      </div>

      <div className="hw-panel" style={{ marginBottom: 14, padding: 0 }}>
        <div style={{ padding: "12px 14px", fontWeight: 700 }}>PIN de cada empleado</div>
        {activos.map((e) => (
          <div key={e.id} style={fila}>
            <span><b>{e.nombre}</b> {conPin.includes(e.id) ? <span className="hw-badge" style={{ marginLeft: 6 }}>Tiene PIN</span> : <span className="hw-badge" style={{ marginLeft: 6, background: "#FDECEA", color: "#C0392B" }}>Sin PIN</span>}</span>
            <span style={{ display: "flex", gap: 6 }}>
              <input className="hw-input" style={{ width: 90, textAlign: "center" }} inputMode="numeric" maxLength={4} placeholder="4 números" data-sin-mayuscula value={pins[e.id] || ""} onChange={(ev) => setPins({ ...pins, [e.id]: ev.target.value.replace(/\D/g, "").slice(0, 4) })} />
              <button className="hw-btn small" onClick={() => asignarPin(e)}>{conPin.includes(e.id) ? "Cambiar PIN" : "Asignar PIN"}</button>
            </span>
          </div>
        ))}
        {activos.length === 0 && <div style={{ ...fila, color: "var(--muted)" }}>No hay empleados activos.</div>}
      </div>

      <div className="hw-panel" style={{ padding: 0 }}>
        <div style={{ padding: "12px 14px", fontWeight: 700 }}>Feriados (ese día no se puede marcar)</div>
        <div style={{ ...fila, justifyContent: "flex-start" }}>
          <input type="date" className="hw-input" style={{ width: "auto" }} value={fFecha} onChange={(e) => setFFecha(e.target.value)} />
          <input className="hw-input" style={{ flex: 1, minWidth: 160 }} placeholder="Nombre del feriado" value={fNombre} onChange={(e) => setFNombre(e.target.value)} />
          <button className="hw-btn small" onClick={agregarFeriado}>Agregar</button>
        </div>
        {feriados.map((f) => (
          <div key={f.id} style={fila}>
            <span>{fmtFecha(f.fecha)} · {f.nombre}</span>
            <button className="hw-btn small ghost" onClick={() => quitarFeriado(f)}>Quitar</button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [modoRecuperacion, setModoRecuperacion] = useState(false);

  // En todos los formularios de texto, todo lo que se escribe sale en MAYÚSCULAS (calle → CALLE).
  // No toca correos, contraseñas, números, fechas, direcciones web ni campos marcados con data-sin-mayuscula.
  useEffect(() => {
    function alEscribir(e) {
      const el = e.target;
      if (!el || e.isComposing) return;
      const esInput = el.tagName === "INPUT" && (!el.type || el.type === "text");
      if (!(esInput || el.tagName === "TEXTAREA")) return;
      if (el.dataset && el.dataset.sinMayuscula !== undefined) return;
      const modo = el.getAttribute("inputmode");
      if (modo === "decimal" || modo === "numeric" || modo === "email" || modo === "tel" || modo === "url") return;
      const v = el.value;
      if (!v || /^\s*(https?:|www\.)/i.test(v) || v.includes("@")) return;
      const nuevo = v.toLocaleUpperCase("es");
      if (nuevo === v || nuevo.length !== v.length) return;
      const ini = el.selectionStart, fin = el.selectionEnd;
      const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, nuevo);
      try { el.setSelectionRange(ini, fin); } catch (_) { /* algunos campos no permiten cursor */ }
    }
    document.addEventListener("input", alEscribir, true);
    return () => document.removeEventListener("input", alEscribir, true);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setCargando(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, nuevaSesion) => {
      setSession(nuevaSesion);
      if (event === "PASSWORD_RECOVERY") setModoRecuperacion(true);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const esPonche = /^\/ponche\/?$/i.test(window.location.pathname) || window.location.search.includes("ponche") || window.location.hash === "#ponche";
  if (esPonche) return <PonchePublico />;
  if (cargando) {
    return <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(255,255,255,0.6)", background: "#0c1420" }}>Cargando...</div>;
  }
  if (modoRecuperacion) return <RestablecerContrasena onListo={() => setModoRecuperacion(false)} />;
  if (!session) return <Login />;
  return <Panel session={session} />;
}
