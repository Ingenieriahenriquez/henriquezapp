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
  const [menuMovil, setMenuMovil] = useState(false);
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
        .hwp-sello-wrap{display:flex;justify-content:center;margin:14px 0 6px;page-break-inside:avoid;}
        .hwp-sello{width:135px;height:auto;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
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
        .hw-brand-name{color:#1D4ED8 !important;font-size:12.5px !important;letter-spacing:.09em;font-weight:800 !important;}
        .hw-brand-sub{text-transform:none !important;letter-spacing:0 !important;font-size:12px !important;}
        .hw-suite-card{background:#fff;border:1px solid #E5E7EB;border-radius:14px;padding:20px;margin-bottom:18px;}
        .hw-suite{max-width:1180px;margin:0 auto;border-radius:26px;padding:6px;background:linear-gradient(120deg,#0B2A66,#1B8FA8 48%,#0B2A66);}
        .hw-suite{display:flex;}
        .hw-suite-l,.hw-suite-r{background:transparent;}
        .hw-suite{position:relative;}
        .hw-suite::before{content:"";position:absolute;inset:6px;border-radius:21px;background:radial-gradient(circle at 80% 20%,#F2F7FD,#fff 60%);}
        .hw-suite>*{position:relative;}
        .hw-suite-l{width:40%;padding:26px 0 26px 30px;display:flex;flex-direction:column;gap:10px;}
        .hw-suite-l img{display:block;width:100%;mix-blend-mode:multiply;}
        .hw-suite-l .hw-suite-head{width:84%;}
        .hw-suite-l .hw-suite-dev{border-radius:14px;mix-blend-mode:normal;}
        .hw-suite-r{flex:1;padding:26px 30px;display:flex;flex-direction:column;justify-content:space-between;gap:14px;}
        .hw-suite-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;flex:1;grid-auto-rows:1fr;}
        .hw-suite-chip{display:flex;align-items:center;gap:9px;border:2px solid #0F2A5C;border-radius:30px;padding:8px 14px;background:#fff;color:#0F2A5C;font-weight:700;font-size:13px;line-height:1.15;cursor:default;transition:box-shadow .18s,background .18s,transform .18s;}
        .hw-suite-chip svg{flex:none;}
        .hw-suite-chip:hover{background:#EEF4FF;box-shadow:0 6px 16px rgba(15,42,92,0.28);transform:translateY(-2px);}
        .hw-suite-pill{align-self:flex-end;width:62%;max-width:330px;border-radius:30px;}
        @media (max-width:1100px){.hw-suite{flex-direction:column;}.hw-suite-l{width:100%;padding:22px 22px 0;}.hw-suite-r{padding:18px 22px 22px;}}
        @media (max-width:640px){.hw-suite-grid{grid-template-columns:repeat(2,1fr);}.hw-suite-chip{font-size:12px;padding:7px 10px;}}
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
        /* ===== Factura: colores suaves ===== */
        .hw-fac-azul .hw-modal-head{background:linear-gradient(135deg,#27478A,#4670B5) !important;}
        .hw-fac-azul .hw-sec-title{background:#EAF1FB !important;color:#25407A !important;border-bottom:2px solid #CFDDF5 !important;box-shadow:none !important;}
        .hw-fac-azul .hw-sec-title svg{stroke:#3B63B0 !important;}
        .hw-fac-azul .hw-total-box{background:#F2F6FD !important;border:1px solid #D5E1F5 !important;border-left:5px solid #8FB0EA !important;color:#25324D !important;}
        .hw-fac-azul .hw-total-box *{color:#25324D !important;border-color:#D5E1F5 !important;}
        .hw-fac-azul .hw-total-box input{background:#fff !important;border:1px solid #CBD7EE !important;}
        .hw-fac-btns .hw-fac-cancel{background:#fff !important;color:#B4504F !important;border:1px solid #E4B4B3 !important;box-shadow:none !important;}
        .hw-fac-btns .hw-fac-cancel:hover{background:#FBF1F1 !important;}
        .hw-fac-btns .hw-btn:not(.hw-fac-cancel){background:#3F9B7A !important;box-shadow:none !important;}
        .hw-fac-btns .hw-btn:not(.hw-fac-cancel):hover{background:#368A6B !important;}
        .hw-burger{display:none;}
        .hw-overlay{display:none;}
        @media (max-width: 640px) {
          .hw-burger{display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:9px;border:1px solid #D5E1F7;background:#EAF1FB;color:#1D4ED8;cursor:pointer;flex:none;}
          .hw-mobile-topbar{background:#FFFFFF !important;color:#111827 !important;border-bottom:1px solid #E5E7EB;}
          .hw-mobile-topbar-sub{color:#6B7280 !important;}
          .hw-overlay{display:block;position:fixed;inset:0;background:rgba(10,30,69,0.45);z-index:59;}
          .hw-sidebar{top:0 !important;bottom:0 !important;left:0 !important;right:auto !important;width:80% !important;max-width:300px;height:100% !important;flex-direction:column !important;flex-wrap:nowrap !important;overflow-x:hidden !important;overflow-y:auto !important;padding:0 !important;z-index:60 !important;transform:translateX(-105%);transition:transform .25s ease;box-shadow:none !important;}
          .hw-sidebar.open{transform:none;box-shadow:6px 0 24px rgba(10,30,69,0.25) !important;}
          .hw-brand,.hw-sidebar-foot{display:block !important;}
          .hw-nav{flex-direction:column !important;width:100% !important;min-width:0 !important;padding:10px 12px !important;gap:3px !important;justify-content:flex-start !important;flex:1;}
          .hw-nav-btn{flex-direction:row !important;gap:11px !important;font-size:14px !important;padding:8px 10px !important;white-space:normal !important;text-align:left;}
          .hw-nav-ico{width:28px !important;height:28px !important;}
          .hw-main{padding:68px 14px 20px !important;}
          .hw-suite-card{padding:10px;}
          .hw-suite{width:100%;overflow:hidden;}
          .hw-suite-l{padding:18px 16px 0 !important;align-items:center;}
          .hw-suite-l img{max-width:380px;margin:0 auto;}
          .hw-suite-r{min-width:0;width:100%;padding:14px 16px 18px !important;}
          .hw-suite-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:96px;gap:9px;}
          .hw-suite-chip{height:96px;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:5px;font-size:11.5px;padding:6px 6px;border-radius:20px;overflow:hidden;min-width:0;}
          .hw-suite-chip span{display:block;max-width:100%;overflow-wrap:anywhere;}
          .hw-suite-chip svg{width:26px;height:26px;}
          .hw-suite-pill{align-self:center !important;}
          .hw-suite-pill{width:100%;max-width:none;}
        }
      `}</style>

      <div className="hw-mobile-topbar">
        <button className="hw-burger" onClick={() => setMenuMovil(true)} aria-label="Abrir menú">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        <div style={{ flex: 1, marginLeft: 10 }}>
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

      {menuMovil && <div className="hw-overlay" onClick={() => setMenuMovil(false)} />}
      <aside className={"hw-sidebar" + (menuMovil ? " open" : "")}>
        <div className="hw-brand">
          <div className="hw-brand-name">HENRIQUEZ SYSTEMS SUITE</div>
          <div className="hw-brand-sub">Sistema de Facturación &amp; Gestión</div>
        </div>
        <nav className="hw-nav">
          {NAV.filter((n) => puedeVer(n.id)).map((n) => (
            <button key={n.id} className={"hw-nav-btn" + (tab === n.id ? " active" : "") + (n.id !== "dashboard" ? " colored" : "")} onClick={() => { setTab(n.id); setMenuMovil(false); }}>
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

const SELLO_EMPRESA = "data:image/webp;base64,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";
const ICON_SUITE = {
  cart: `<path d="m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18" />
  <path d="M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25" />
  <circle cx="18" cy="20" r="2" />
  <circle cx="8" cy="20" r="2" />`,
  cruz: `<path d="M4 9a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h4a1 1 0 0 1 1 1v4a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2v-4a1 1 0 0 1 1-1h4a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2h-4a1 1 0 0 1-1-1V4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4a1 1 0 0 1-1 1z" />`,
  users: `<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
  <path d="M16 3.128a4 4 0 0 1 0 7.744" />
  <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
  <circle cx="9" cy="7" r="4" />`,
  gorro: `<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" />
  <path d="M22 10v6" />
  <path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" />`,
  pill: `<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7" />
  <path d="m8.5 8.5 7 7" />`,
  chart: `<path d="M16 7h6v6" />
  <path d="m22 7-8.5 8.5-5-5L2 17" />`,
  shield: `<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
  <path d="m9 12 2 2 4-4" />`,
  edif: `<path d="M10 12h4" />
  <path d="M10 8h4" />
  <path d="M14 21v-3a2 2 0 0 0-4 0v3" />
  <path d="M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2" />
  <path d="M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" />`,
  auto: `<path d="m21 8-2 2-1.5-3.7A2 2 0 0 0 15.646 5H8.4a2 2 0 0 0-1.903 1.257L5 10 3 8" />
  <path d="M7 14h.01" />
  <path d="M17 14h.01" />
  <rect width="18" height="8" x="3" y="10" rx="2" />
  <path d="M5 18v2" />
  <path d="M19 18v2" />`,
  brain: `<path d="M12 18V5" />
  <path d="M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4" />
  <path d="M17.707 6.294A3 3 0 1 0 12 5a3 3 0 1 0-5.707 1.294" />
  <path d="M17.996 5.125a4 4 0 0 1 2.526 5.77" />
  <path d="M18 18a4 4 0 0 0 2-7.465" />
  <path d="M19.967 17.482a4 4 0 1 1-7.967.517 4 4 0 1 1-7.967-.517" />
  <path d="M6 18a4 4 0 0 1-2-7.465" />
  <path d="M6.004 5.125a4 4 0 0 0-2.526 5.77" />`,
  spray: `<path d="m12 19 8-3" />
  <path d="M14 6h-2" />
  <path d="M18 8.172V5a1 1 0 0 0-1-1h-2a1 1 0 0 0-1 1v3.172" />
  <path d="m20 11-8 3" />
  <path d="M20 20a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-9a3 3 0 0 1 3-3h2a3 3 0 0 1 3 3z" />
  <path d="M4 10h.01" />
  <path d="M4 2h.01" />
  <path d="M4 6h.01" />
  <path d="M8 4h.01" />
  <path d="M8 8h.01" />`,
  recibo: `<path d="M12 17V7" />
  <path d="M16 8h-6a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H8" />
  <path d="M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z" />`
};
const LOGO_SUITE_IMG = { head: "data:image/webp;base64,UklGRiweAABXRUJQVlA4ICAeAABwdACdASo9AYIAPmEqkUYkIqGhKpTroIAMCWUDsB50S8m14WnS8qp45y3/xfu07X/iv9O/nfNOo6ED1jK+X/O/k756/iv0r95/KH+0e49oP60P6z0Q/k/3F/F/4L9zv7982v6Pwn+Uf9B+YvwEfjn8s/uX9u/aX/D8Y1aX0CPXf6Z/qv8F+9n+u9Qz/S9IPsZ/zvcB/kH9L/1n96/ejmw/MfYD/nf96/7H3gfS7/b/+L/L/6n93fdn+i/5j/0/6f/RfIT/L/7H/xP8N+TnzydT8dz/23BcizS0NjxsmQUnwladIzTDTaUAHlLKDJk4m6Le0i3lszeLz9Gx5J/LiTT2zJ3aw3TrsiR5R62RQjOCwx34h38sqe+XhexxayhSM5SIO3lUZkaGNcPhNKWBmIfpeO1PvC3hylF89I7jVUJtFBcwyPN0Y/GxAyK1UpWcmXlbA3ri2B4CWzaSWxQDH/uVq5htF9Plwpyvnj3V6XtZJ28tbQWIOoQ21l1022C/G0+xxUCZAPwQgY4OvCmc/rwo47DY1wMifunLqF9R/p7eLKuuGVMoNEn49ZVWkz/QoMPqvC5zeR3+KwBSIeVymK2LEndzCk5Y5cdaiMjrOWz1FzZJ1yWYDmWc9fszk5kOPVB1u6Wv3JvQARskeeAZsJz+hXJVPFZlNVOZiXuIY731fTkzv4JapoY3tbycgGLJ1ZWvkZq1iSY5/OFLnvUyrXMScAJoutPLyzqly/IhY0HI8teXh49bp3BQpzSzN57Nv4Um98u1NaqpXZtU37CIc/SlsQK4dxxGy3gRBZdYt3D22sP86KLO3PSPxQDyX1P5VSh0+0wPHOr1h5pg602hZkXtnC2dqf9CKzGDGKNOjnREGSN/D6rNW0EF4HTJiOSn84jCwMiNTf7MDsB31BISL1D5vMejc+yBvE3GdfQGIQYrdF0NJm6R7RT70gluRFOJdv+FwYW443uGJIKHJQtP6zxNNZDoWz9Bcvi2u/CEEKkgI83X88pg56pTbGWKrXrs3fm6N0aOk/wjKXt+SvYJn7tu9Dm7OFZMHkphZm0WBKbfaj3xMsUDzQ08Kox2fovU9BMqefJWrXmUKFJPYs9b2csvvhHFHKlblKbUUdE9PjPu0BJB+4r3TLWNm6lND+I2LSaFPUHKxv2bE6p9EQhSNT8OC/0RQgIFgk0Gy1/p/8Y1tY/fCrthBaHn5hnz5WJ70LFuDac6y6RinX2G0ivZqInhQHoXP16cyJ+HSEAAAP7+gSrKap1LNMmi89vQa5J+BxOhZ/IhWE4oWJjuPzrTRFE9i9QEkNgTvZXf4T/9Ydj67zLvhzDKpcjnOKHzvcCAcakPAZUXoost++ZdHNOJO2wyTqW80DMhVJBTyAtOS9IXBWAKTIu1wdZjDSZKffEVfN2xz+qLItO8ye/gqUH3uX4E4bVHGU2G4hgLDsgWrLgG9DCwi9Av5qHUh0G/WtbBTWpNVtwcZge7YE+h7I+GfRqYvL1XmcIp79GL9KG+E6sAxMA/YcoxSaR0zjNMlkJQrDdN6+2aDWDMEROlH4Dle7PfcF1Vis2O6ltAi4xdDQBaWFKQif/FxM8nvwChILL7+o75slgY6CSeKjTb8wWGfzgZCt6JhOYa0W7UQiBDwu0oKgHYssTL2S9UsrXZM0WsXwFSuc37koadqiLjs0n5mH4nSBatmbHLF9IWZSN5ztD/Q2FzfdNAGpkaOQSQTXrC8BRopGra4qKUyDT1067r0igIEiaEv96A30lSiufGl6JJS4EfhYkvEll7wf+fkpKUluQSgJhOb/UgjgZ1rXxQ2xHkDuH6wihFWioJ0GoErQ9/i2LSreONbSlsoRA/sv0emxb5muKWpQvjJJ0QJu27uT1bjyZvu+3LaZybD/iI5o6qtfJTQZR1fZ7+tyblN44Zs3XQx2tzE0qUkA1hbQutCH8q3Ua7cXw7SzBa6x199f/EjvnLZ3TxeAMSvCmN3IDsSJ5XEEy80v4wBqKRDHsk1iUMZrPySQrqgatbghQTH3QYbG+1qbgJAHGDITx4Zq7Z2uRLdMXwA/41Gz3TWh4DIMCOgFqRQGX0SvkHX6UMC4RVd6VhTSkoePwvajLBMxKrr1QY7XXm1E7GP3shk0Oi5lf/zClTvqR5CaU2bc/BmOd3AW3xBjGagoJJzQBU1uTPwys7I/D6dz+ucSGq2pRnectNbtRqSIkle+I/u1Sy3LxwXZq8iFMzO4MZnV5Y1ZD8OquqbKapUuf6JeODtgtB83aiz2Y7adv5eqnph5i+B4XZo9pHR6X4Um9VxjwdPkW+T+74mtKfvStCXoKdKrquN8VeuU9U8KaygP+luXlIeeMNPkWD8KZ7OaguoSddd+lnv6wW1RB//pUW3QFrYgiFSiyMlqUVx0hsUUzHaF87fkhFmyqiJcW4XSQOM5kmMyrWK55lRgvXHw7zA20jKaTPXEsaLxuRZoTJJI9FTmgkEH/oJQnXEu4iX0XCrNOcK3qxxOMvxFdDYUda8XdGOLYhJTNqYBc09KrDl/4vMgRA+9vos4ltVBT26O/hpo3nt9Dr+H1nNPoXr68WxSpiR27OeSiLxn+fR0N9K+/F3LuLz1wSeYqhn5Qlfj+eyTGr2+7vTbTv3lUTacbrBKWPs91kpaJhymqeBknF0HowqYrrGhPN/18yb3dK1KfIO/jUTdnAnc7imIGIBNmYo5K4UtptC3yjVO4wmnxyGaJyp11/mwyaB1ZJzcCYjvPMdRJyKbtvs+6Rk5n9DmkzPKIxSoV+aFabr3c0MmXOz+04ng/PefUjH9ndtTRndqERQLewTSiaM9NOQ2wdbynWfZEZitiDk3mK0OQMwuNUib/rpcXtQ0SweJOCmml9lpotQka/7UuHnsoRhmRIX0fahbB3mgtJ3auKW1EDcNHPSkUqUBXoK0Nroj9+2Ax2gDbWJQ6aEKPRR1wDijrRm+fv1IQ/VITJywoyuhqH3MdyRjc6ko3tYCjSYYrlC7n4PP1AXvDwJBPhCt3UjmeyaW7r/VVd9UQvznaHt9voz96ylb/eqJuLWN52Bk/Ww0u1rGmoQfa4KjTNgYb7TFxcn4WaVgx8/qNStN7NW3egkw2pwHXm+fQ+jDvrTro0PVbjKNniMjwfDBl2EV+RijDlKbuVTymqGeu6n6BS6an4YJzsBnKlxECI7Vi2dUnbi749h67vI485LLox0NRDmILmKB1/pu1v5yy9GUWjVjH9Oa+U+qwy8QCUeFO1n+v+eOSZu0AcLnV6S+RxLmfsHEBtLQcKrC2cu9TuoGyLuxjKy0VOdqfhc//8uRm8f7yi/Jrsxpf/vYV8aMNeswXZh7au7Rjp4OeiHOoVhTGehYa/HNMSGqB75ic92oBZ5Udha4kGBx2rmlbVv3cJItSe7iTiv5UBa+3c0hSlr5wGy0wqISvFlJFGAYLi7729J0OM1H2fnT7M9kglsIG9lkEngl/ZvZI03ARotoZc1PlVof+jTcYMVsJjAIrospO9JEbWFYrDPygZA7+uXILDTfYJA6a9syp+msXm6vCweEsVFsl60yvaSua6sc1CYwQKrtqnYEcEXLHhRmsT7VCdmoyl7e/iXbvTObhg/Lxj+KsA70dbkiI1r4ltZL7svIw6QZI5mw+QuBMBImJGE+JsuzsI/V3pkn6grwM1VodjQwrpAPSNUg/e5ARDLtSPT/cFrf/DGAp9wNhUR+oDre19/LJbheUEAAu5frharMn0A4BXERfa8UJAuu3wWk18jkKRZjNXOATjXnP/GYdPbhEkbtBmWmt/Q+KH3GZPImzYA6wFwvJ3L75gqIG6J7xi8ZCph+qGZ1+SZuY7pK+bQOgWO+QgbbMs2H5Y04sBuTTMwqqh2Shq87Dj/iQw6riAu5F2DdccS4W7+Q+Czn7Tedqc/wREyOtgvOoXlMSbzi23jPojltqIab5ZAIDOMA9sV2xk63dlxzjjPL0SckLV3bcjBls6W0Ot2HcD4tjkcTPmBbBEfIHQFryO448uIWGt6f7UoLy5ieDTAoUKRk0LffOPq0qe5Z/1/SWPp4EOZK4hOLFS6r/H/uMlgjKjsfbv3bKsBAeTcUcq97QmBYE8w6fNjc+23rNq4IxpogDukSbsHiUpxqj6ut6/a6uddiItyK2ZoA7wIpcEiMLfODUvspl27ngbj3R+7qzyZsOEM9S3AitAm4eeho6snMQKmKCtXUZCBQYH9m9c3K5Y7ddJQg1gLpja6QbAQj8lEru+fR24A9RVUxqhMEd8/jTWwCRJfvobnI3x4VQy2zhM4lr0OFMWSTHJzbdNWIsJwlITIO3D0ExmwoBU44Tk3XedHuLJNzifFdRrag5oJooCjytyii9HcMSscfZwvXVvu/8Z0yEZUb0UqB+WZqyGYthE+ccCfXPBGzQLymHqxvMZpZi//F3Fe6SSdSR7QMPe/2bnDr60jePVNyiaKRkUiXbMXYwhAYCuaeqMZfC0a9cZQ7txD1KK1l7I1WCkobhhYCreoMk4obsSJVOFZZn20kBHrWq1CYqm+xXBILNc4ImhS+qUP5mbBJCtatp8QewOX7VQoA6X2wwVQJepVNPATHBBzKbf+B0AUUTG0O3JYMxv4G4z6+DU4tNgmiiuAloFaTcVawBC8E/g1/qvqkL+oJ/Mc6P+Qo4yLR+VATfNNQPZDeBzeD1GGAqJq5EDlOLAXaQ6Nk6O+QF8EdpuAA9pDQUDzFETTuTB2mhAmeSJgrmdrPmSEbuMljR0+YrQ0jJSFjvfvA99jUhSf1bZMgPR3At2ylpgEn76CYJ2XupfvVJ8jbgDYv0qdV/uhA+P0IO1TgtBqQON7LTcjni1u9nSEkgRXjbpjnePw0Ir5F5glc8I98o+Goq005zlGxipOA9xbDjY+v9zc4IfcUF8Ie4VTgFMHyEHkUO0l26qeADwoo/1Ost01pBxUv9yASG6drOVmthQITe6wGg/nTuTFWbdEBcbgWVd9A+Mq+b5W1GT/0bYstbk+pOw2EjbYEPd5gXOgnnZ4Na0nEcaQhESwzgG7au3gRFks64xqwrjjJAlqGhHoWL/jZsEOGDoMfigmCqjeKZn+srox0w/2I5USZyMEiwFLtRe0q9VEgXr4gWX1rF76lv+litV1m3PslYV4v1yYvccpuKKWYqiq8tpcgFnRB5E3uwBeQ/KNCRs0YLPwAmdwO54I3LrGCTq/6NkQ4D0TEpb7N0sPGVrN7w9eBMWoNIJdkd0a6SwAV/7v7tkXWQdSXEsHF/pnP6u/eUhHw+8wSgmBXhsXT+THbkSzVFWxiRr8VSZpHzac+cos0WEVh0F7+qs6TuNlCGb65Nng6DWgSlVPPQqYIi7MiB+3I5MRzmWdjmA5SeKMwEWfthEptOVI/eEhCzPgeMDItxpNdsM8d0zwFwRTjKmtQIZ8KPhOpoDztQ8gjcvoBNa800E+dOH/0sG89vYi0TuG6k04zVIkR0jmGV6UFTDo6i5UA4Xw6g3O2kibml6ArUoEMxwc6V+hdlUkoSAHPt4VKDYSZ9bwxMkxTJxQo1qTx4TtNSXGN9LoAxexBlgfvM4yc7VWaAtKJRVv+0kvRaD1w3aHf4eprJF0YcZesNQUoppKEIJr1dv5JaY8ocfQNyAlXGiquQ4AdXdAB/m9y/U0ENfd8ExuAOZKUSAexUs9NQg6nLpFY/9yIhNJUjuRLU9eC2knjezxyigVtPNT02anFiis6rAun583Ljmmo9Ye2PWRt60HgWA61gbp1h7WOVd75a2hxZv1CkTRQvesKIKj/03/f0cHDCbnkfc1xXAntIPUQ9o86SIjDi1X8ZHX1gakIZmq03doOUX6mUFC3/DQl0RY5pDTG/XdqPe06bhr4HnEpFzL/JMYGrqzMZdKUqiE+o2GlDmj2Y90V0h7GF/o4haPT373rMt5Ugx+4Gx+rcy2QhI5lLSaAj/p81R1EOjRpZghO7UQ2V4fYZ8sAfvcML3cteRpZa3M3Xo1BGqNEuc49irZj/CqUcCjSvt+gNEix3/indM0teKx514hKaJrYMqbqDvRA9lDqHVENiZB2DWQlMgPrPiv+u2rN2GhJeSg577xEnKYO2EXsLnDvHxubHcHLi9gLQ+09/pl2+qR7P4lT57bfqIQ7ci1fhSr0axHG23mVk/PuLm9fnRFGUP3MxYhEe/wPgP+pk51nZYRjkOGvmroYAPIlxJfh0XQnTxEsRDzLO7KrEYlDTM6cj/gPWpkNgznYfJ1a/qTP9DFejiZzwiMuCgqJXZeAGzpI7TrE2FOBwqZy7CdVtDfzxp+PRf5FOcHPMvTbWEu8dXkx8kLDT8wZrwSIpbpKHma3VUvSTRLJO0UsOAfR6ZFllgOkh7WA/6Sg0536qTyqE9n6e+LNvVP3BOEyADdRPFkL4zKZOZ4i4q/BKVMelO2WvyA+f7RH7dJUyca0KiO5R/OrylRHS+j6ssITyIscG1wXQXp0TuH4mGXdHh5SuZFx6THxNBRDn3i3gJfEm5N+oeTWU6I8wqxUegPgALx7/CA1nDXbwaqwm0/y3/FugLMJYCHurMg0F9NKk/wUWmd0tTovTJ5fE54MNHgbERpLh8QGJ/kjmvJxGQynpUKkqjJiwTPAkEpDm4QdPShK/oSBzJvssKMLkVEW4OJAJAZvjd5fcvQe0mUlBiKvBRjZZGQlj5Qv0jIuLFTRZFXRIYSXTLDCnz/2/ebeVg1oaqiUxQKnrZIB/jA8Dylwnz8/423hq95tgRWoXm3ksY56TZfN7Me/ENbbH1yIzZ3NGnGvbQNYHe7nNA0ztFBCf5JF5e+IsSxv9YC2Fw+j19MNcllWNL3H0WppYsMDyKZ7EdfLBwYxCPtLCQLw6tMo1/nwlHafgk4aj3PlZG8i92hmVRVRUrQgqJwvTPHQ1jNzmxsJphHP1mdZqF2W3NQX5807TKuGs/4CxDRvcUCl4UlwcNkagaByO3wdbhhDpIaKqZrcATl9+Sg9DwDwkIOUoU/9tobkWlCJSWFExJQM/SZzS/8JX13alnHYrNgvhgC9MpNCeW2NCJwGrQSuG6YUFYpOhoZgI9lMtG0wjx4tfY6lpqioXGAhill13gs15w13NR21zbkgWjELhvZO2D5EV9PykrsvsxPkRDEMl6Fgl0OrQxuBF16rpv6enjrYyQuak3EteKJakPtWl7lBEJ9wacytKZfIwC1o0EFmH4qsho6M3D57quCqZiAh6axlrdfbTxfxzo1vK4gwh1z+Q45E03t44/f4kmgyZ/vB+8PWr6qWor+HID0wL3eD6+Wr4UVLryPenBFLxYI7xxVrc7U1zc3/N2rfBGnYZcCgEpy/CB4mbshZNS8vl+qcASa+ECPzvbOVOhTr/9vj+FQpmPI0TnGOdCJHqfvlmY/RylSW8rq3QOXo+EfXTMkbpJuz0Hr/hWtduB7kaD2VnfndSS4t+qz7nSy3LinGd17gw7klhe6b1Rsf8F4B1L41VYJrEDZojtAmepHfqJVNkLDyhrZmF6VEiA8rtiSX+pQRXeHjj4ptEhBqg/h1rJ9iWR6zKeiL0Bj+EiB6z+cfxq8WEFc4UtQyOuHtY/BC43lUir+lqhhoLPqevomNtQQFr63orUpdl5+CbRugTHLv1+OpBWupt7SlO+vCYcnWu9KFkAvKpbKeNPcGcxQlwTBmWXpasGo8Wt9YIX+3vZ9x/K9g2q42tAgXxzEuAiCEd/rJMN6g97s36akr35HSA5yCC44jRktvehzLSYvgp5adxL0FBH5xTav4aNh4vISy5y7rRQv2ckNX17bTz80ozhCHO9sMCxalHt62LehpOLgaicGDwLwxi0yQpo4DwihJarwVIqTL1ESrX7zxxSY1/V6kYXGt849wcNsj4SguRVdQZv2WUV86yVxunJhX/F2rXtZda2uQsM65tBxRfbL5BwvnJRl7k711u9vKAIL/SzRLMq1bMUuefSlVjmUp5xfPexYTTeXTz++8evQv5NhKhMj4vmZxgUz+XDnX82rM0HFiPxntpN3usfyQWLX1ZwmCMeymWbDLZ9SYX1bswKFVOpI/AB6jq6H4XCP/g7C5F48Z4tuC0FOmv339WZaglHvdmDU1aspGfGOYuXoqMHfKs2wOF1Q/o57SvIwXuwWczYPshAAgAfWmjDDl5IZ+SM+IL1ncx5s0SbfrbFkHor1yAEvq2yLMnk1pRo7f8JYfv+Ld2tolkBapqO9u40xbASwYHvV4K3uX3gh9U3NFAdIBZGz+xG1VvZGyyA8Oe9mr0fpe+JHERex9JK9ED27TzbFks4PBb/HgZE8W2M7AjD6t/2rIy+isLytSgBzp48+sj59PQGbjAOeJTJauZdOfi09MMWlELcSIBGWxbyt5tziau/VoFpLrw0uHPIvfEtAmwNs1z0uaj/yHeC9OFFZdfIAafrBCkRKfTe34E9ugdOw7MFUsNiUToyDOVrd1jeTWy2JierCfcqfKV+cwO+M2PkiwOOCD+hGwiilAyik3KgB3Lky6YNpvTWMu5YVYtcmgfaedAJA4NVxhpuJWzyj2oKyxxDSeoDokvBXrJPsbx9KI6RII+Fy34sNtX27lNLT3mMRtJafU5pJF1BKcwbsYHL5258aJg1DIXHyuUaLpsCMxkt1l7/CC9J7ghDv5+X6L6Yrv4/O4dMp8aoM9KcO9mcx2JM8YDvqPgUTUoRBIYFAI/Mh2zq1dOgB1haH9yg83SW/rSO7bj5HtfNQjb1EmnV3WNTIb4CSF9h5z0vy9JumO9I83U7+nopkQrmpaKgdRso9OJ+GmYY5juNJGqNN+6NPG1z2HYCdL3XD9QT7JjXaQp+KJP0SvBEv1xHh4xJbTaffXa5KPKhfZ09wyuoPP1uxzuqeRWQttWbqQTPOIxBM/OypH1PXmwCELava8xU7sYV0Gi861KvmHJtpa8iwkcU6OfSmdaaoRdtTn/+LjhvAXtGMvpYLtdRwaeD9iiyG7c6J4wfl2fbZ1EFWG29RkqpyFEQTyQ5CzDWlhVdatW7EEaJPsNTt2EZQYhDH8Ykw5tD1FTCc9/GpF6lws8Yq3me+cKFcZxxXv0ZzvyMzxFlckA3kLA25NnbnA1CJrgtw2GJE8iouEf8SUnjvJj+0NWqpuyL0H9EjapGJfkK3k/SH9W4I6iggQHyyiU7dkTXcOH/y47zNU+HOFSLQcB1EmtVryMyJL+W97KpZHiMjiSp2FZphUZr9K/CSZ60b5k3oJe7yhPi1XmgpPfOFoa8cOyjOUrA1bLLz6ELV5f3VXz/c9Iz4W1bP8Mi8MBg3nEnX52WckOm57yozGRJy95NiK8u34ivNqd2MdZx2++7zaQ0sb1l6wPyrEXdqk1KhaxlU0989/gCPSuzp/NSscCqCCKG/uVOkHsBGvRDqAOoyEKF47+lt74PpRd8gvd+WwBQjAQzLPeMcmBrarYHgVLB0VOjFcy7SVVUyejZHBbRur3JBazOaDOl41lzWf9FQ1H9VNYDnhIkO4Tz0wOc9QEexIFMP9ncFy9Dw1Wb9Et9Htkb9KL8MHM57vPp4on0qpUdMDEjZeughlI1VW1pQLMZNmcT/2gF4uH3obFeXYXREh1x7w+diNZkUnqk4xTUBkpKHjBEZx866C5Ny5Alvj48gIy1EzkdqURyLBnZVekaN1lwh1p7vwAGUtt1ouTP/SVC38LvLiow8V5l5HFp0ntIg4t1mpNBrxoPUrM9nhmdMIxaiMN3yVZuZ9jZxHRPWHnMVFtMfwnW37Hl0Ln9XCIfTqpSh/MOirsWTiEBCP6x6K+aWWHO1DRMt0q1ym8Z10dJiAkfo8EbI8IEvllqVTwdTIQ4/2MNzLucROwdY675q47YHynniI++Ru2XoOhpZfGf8IVflvXHq64z6rCgkzf7qWw4Q1LZJoOY/+BoDmOldGKZW8+dxlx4qSxYQHTOfJImrrUiYVGYz57NfMlcNcEfgvsuhBfFV8Ln5fYs+DJU2nlrd8XpIRNSWRbeyVdl9Kmt5u/R/U9O0oA/fCLqSDmy1uC2mmhz+EE5shF+Iyf8P50mdQLOskHKf1jfHGIsQ1O4VYE8AR/FJU2V5MOBdjjnpHlF9eY1209XdRDb0U8crtttMcSyzejk27QGIgDMFmpyMByD7e1tZXjobDrN8Ayvxuc23tG8SNm2wBxNKatc0/uP0DtUK/nuOLwJiPh5KLlGgUTRmzjl9td5ueKEFQW2ZHW4h4wc8JLFdLLmgK9V1Dve46kqIf+FBe/aNbGZ8FRvgkOE1xXJC4kK91FenaNzRmv/84dA/+kiv7EWeFBBEBZQK1+5fCWgs5OYGq5p2GAAAA==", title: "data:image/webp;base64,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", dev: "data:image/webp;base64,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", pill: "data:image/webp;base64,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" };
const SUITE_SISTEMAS = [["Comercio", "cart"], ["Farmacia", "cruz"], ["Nómina", "users"], ["Educación", "gorro"], ["Préstamos", "pill"], ["Clínica Estética y Cirugía Reconstructiva", "chart"], ["Exequial", "shield"], ["Software Inmobiliario", "edif"], ["Rent Car", "auto"], ["Psicoterapia Individual y Familiar", "brain"], ["Auto Detailing", "spray"], ["Facturación y Gestión", "recibo"]];
function LogoSuite() {
  return (
    <div className="hw-suite-card">
      <div className="hw-suite">
        <div className="hw-suite-l">
          <img src={LOGO_SUITE_IMG.head} alt="Ingeniería & Tecnología Henriquez" className="hw-suite-head" />
          <img src={LOGO_SUITE_IMG.title} alt="Henriquez Systems Suite" className="hw-suite-title" />
          <img src={LOGO_SUITE_IMG.dev} alt="" className="hw-suite-dev" />
        </div>
        <div className="hw-suite-r">
          <div className="hw-suite-grid">
            {SUITE_SISTEMAS.map(([t, k]) => (
              <div key={t} className="hw-suite-chip">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: ICON_SUITE[k] }} />
                <span>{t}</span>
              </div>
            ))}
          </div>
          <img src={LOGO_SUITE_IMG.pill} alt="Tecnología al servicio de tu empresa" className="hw-suite-pill" />
        </div>
      </div>
    </div>
  );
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

      <LogoSuite />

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
                {!esFactura && <div className="hwp-sello-wrap"><img src={SELLO_EMPRESA} alt="Sello" className="hwp-sello" /></div>}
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
