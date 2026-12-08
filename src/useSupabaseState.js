import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabaseClient";

// Mapea nombres de campo camelCase (los que usa la app) a snake_case (los que
// usa la base de datos). Los campos que no aparecen aquí se guardan tal cual.
const CAMEL_TO_SNAKE = {
  clienteId: "cliente_id",
  clienteNombre: "cliente_nombre",
  marcaModelo: "marca_modelo",
  userId: "user_id",
  esAdmin: "es_admin",
  tipoComprobante: "tipo_comprobante",
  ncfManual: "ncf_manual",
  aplicaItbis: "aplicaitbis",
  notaImportante: "nota_importante",
  avancePct: "avance_pct",
  avanceMonto: "avance_monto",
  montoApertura: "monto_apertura",
  montoCierre: "monto_cierre",
  montoEsperado: "monto_esperado",
  usuarioEmail: "usuario_email",
  sesionId: "sesion_id",
  fechaHora: "fecha_hora",
  facturaId: "factura_id",
  creadoEn: "creado_en",
  fechaIngreso: "fecha_ingreso",
  empleadoId: "empleado_id",
  empleadoNombre: "empleado_nombre",
  sueldoBase: "sueldo_base",
  aplicaLey: "aplica_ley",
  horasExtras: "horas_extras",
  otrosDescuentos: "otros_descuentos",
  salarioMensual: "salario_mensual",
  pagoDia: "pago_dia",
  sePaga: "se_paga",
  descAusencias: "desc_ausencias",
  diasAusencia: "dias_ausencia",
  horaAcordada: "hora_acordada",
  jornadaHoras: "jornada_horas",
  pagoProporcional: "pago_proporcional",
  tardanzaMin: "tardanza_min",
  diasPago: "dias_pago",
  diaExtra: "dia_extra",
  tipoDia: "tipo_dia",
  montoExtra: "monto_extra",
  fotoCedula: "foto_cedula",
  fotoCedulaReverso: "foto_cedula_reverso",
  tarifaDia: "tarifa_dia",
  descansoMin: "descanso_min",
  pagoId: "pago_id",
  salarioHora: "salario_hora",
  horasOrdinarias: "horas_ordinarias",
  horasDobles: "horas_dobles",
  otrosImpuestos: "otros_impuestos",
  prestamoMonto: "prestamo_monto",
  prestamoCuota: "prestamo_cuota",
  prestamoSaldo: "prestamo_saldo",
  salarioOrdinario: "salario_ordinario",
  pagoExtras: "pago_extras",
  pagoDobles: "pago_dobles",
  totalGanado: "total_ganado",
  facturaSuplidor: "factura_suplidor",
  fechaVencimiento: "fecha_vencimiento",
  condicionesPago: "condiciones_pago",
  telefonoSuplidor: "telefono_suplidor",
  direccionSuplidor: "direccion_suplidor",
  rncSuplidor: "rnc_suplidor",
  fechaVencEncf: "fecha_venc_encf",
  cuentaId: "cuenta_id",
  saldoInicial: "saldo_inicial",
  esPredeterminada: "es_predeterminada",
  cuentaDestinoId: "cuenta_destino_id",
  esAutomatico: "es_automatico",
  ultimos4: "ultimos4",
  plantillaId: "plantilla_id",
  limiteCredito: "limite_credito",
  gastoId: "gasto_id",
  tasaDolar: "tasa_dolar",
};
const SNAKE_TO_CAMEL = Object.fromEntries(
  Object.entries(CAMEL_TO_SNAKE).map(([camel, snake]) => [snake, camel])
);

// Si algún campo nuevo no está en la lista de arriba, se convierte solo (condicionesPago <-> condiciones_pago)
// para que agregar una columna nueva ya no cause el error "Could not find the ... column".
const aSnake = (k) => k.replace(/([A-Z])/g, (m) => "_" + m.toLowerCase());
const aCamel = (k) => k.replace(/_([a-z0-9])/g, (m, c) => c.toUpperCase());

function toDbRow(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    out[CAMEL_TO_SNAKE[k] || aSnake(k)] = v;
  }
  return out;
}

function fromDbRow(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[SNAKE_TO_CAMEL[k] || aCamel(k)] = v;
  }
  return out;
}

// ---- Sesión vencida (JWT expired) ----
// Si la sesión se vence mientras la pantalla está abierta, se renueva sola y se reintenta el guardado.
// Si no se puede renovar, se avisa UNA vez con un mensaje claro y se manda a iniciar sesión.
let avisoSesionMostrado = false;
const esErrorSesion = (e) => !!e && /jwt|token.*expired|expired.*token|not authenticated/i.test(String(e.message || ""));
async function renovarSesion() {
  try {
    const { data, error } = await supabase.auth.refreshSession();
    return !error && !!(data && data.session);
  } catch (_) {
    return false;
  }
}
async function conReintento(operacion) {
  let r = await operacion();
  if (r && r.error && esErrorSesion(r.error)) {
    if (await renovarSesion()) r = await operacion();
  }
  return r;
}
function avisarSesionVencida() {
  if (avisoSesionMostrado) return;
  avisoSesionMostrado = true;
  alert("Tu sesión venció y los últimos cambios NO se guardaron.\n\nVuelve a entrar con tu usuario y contraseña, y repite lo que estabas haciendo.");
  supabase.auth.signOut();
}

/**
 * Hook de reemplazo para useStoredState. Se comporta igual desde afuera
 * ([datos, setDatos]) pero en vez de guardar en window.storage, guarda en
 * la tabla de Supabase indicada. Cada vez que el componente hace
 * setDatos(nuevoArreglo), este hook compara contra el estado anterior y:
 *  - si un registro es nuevo (id no existía antes) -> lo inserta
 *  - si un registro cambió -> lo actualiza
 *  - si un registro desapareció -> lo borra
 */
export function useSupabaseState(table) {
  const [state, setState] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const prevRef = useRef([]);
  const pendientes = useRef(0);

  useEffect(() => {
    let activo = true;
    (async () => {
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .order("creado_en", { ascending: true });
      if (!activo) return;
      if (error) {
        console.error(`No se pudo cargar "${table}":`, error.message);
      } else {
        const mapeado = (data || []).map(fromDbRow);
        setState(mapeado);
        prevRef.current = mapeado;
      }
      setLoaded(true);
    })();
    return () => {
      activo = false;
    };
  }, [table]);

  useEffect(() => {
    if (!loaded) return;
    const prev = prevRef.current;
    const prevById = Object.fromEntries(prev.map((r) => [r.id, r]));
    const nextIds = new Set(state.map((r) => r.id));

    pendientes.current += 1;
    (async () => {
      let fallo = false;
      for (const row of state) {
        const antes = prevById[row.id];
        if (!antes) {
          const { error } = await conReintento(() => supabase.from(table).insert(toDbRow(row)));
          if (error && esErrorSesion(error)) { fallo = true; avisarSesionVencida(); }
          else if (error) {
            console.error(`Error creando en "${table}":`, error.message);
            alert(`No se pudo guardar en "${table}": ${error.message}\n\nEs posible que falte una columna en la base de datos. Avisa a soporte con este mensaje.`);
          }
        } else if (JSON.stringify(antes) !== JSON.stringify(row)) {
          const dbRow = toDbRow(row);
          delete dbRow.id;
          const { error } = await conReintento(() => supabase.from(table).update(dbRow).eq("id", row.id));
          if (error && esErrorSesion(error)) { fallo = true; avisarSesionVencida(); }
          else if (error) {
            console.error(`Error actualizando "${table}":`, error.message);
            alert(`No se pudo actualizar en "${table}": ${error.message}\n\nEs posible que falte una columna en la base de datos. Avisa a soporte con este mensaje.`);
          }
        }
      }
      for (const antes of prev) {
        if (!nextIds.has(antes.id)) {
          const { error } = await conReintento(() => supabase.from(table).delete().eq("id", antes.id));
          if (error && esErrorSesion(error)) { fallo = true; avisarSesionVencida(); }
          else if (error) {
            console.error(`Error eliminando de "${table}":`, error.message);
            alert(`No se pudo eliminar de "${table}": ${error.message}`);
          }
        }
      }
      prevRef.current = state;
      pendientes.current -= 1;
      // Si algo no se pudo guardar por la sesión, se vuelve a mostrar lo que realmente hay en la base de datos
      if (fallo) recargarRef.current && recargarRef.current();
    })();
  }, [state, loaded, table]);

  // Vuelve a leer la tabla (por ejemplo, para ver registros que se crearon desde otro celular). No escribe nada.
  const recargar = useCallback(async () => {
    const { data, error } = await supabase.from(table).select("*").order("creado_en", { ascending: true });
    if (error) return null;
    const mapeado = (data || []).map(fromDbRow);
    prevRef.current = mapeado;
    setState(mapeado);
    return mapeado;
  }, [table]);

  const recargarRef = useRef(null);
  recargarRef.current = recargar;

  // Al volver a la pestaña (o al despertar la computadora o el celular): se renueva la sesión y se
  // actualizan los datos, para ver lo que se creó desde otro equipo. No se hace si hay un guardado en curso.
  useEffect(() => {
    if (!loaded) return;
    let ultima = Date.now();
    async function alVolver() {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - ultima < 20000) return;
      ultima = Date.now();
      if (pendientes.current > 0) return;
      await renovarSesion();
      if (pendientes.current > 0) return;
      recargarRef.current && recargarRef.current();
    }
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
    };
  }, [loaded]);

  return [state, setState, recargar];
}
