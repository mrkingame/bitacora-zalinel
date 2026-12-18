(function (global) {
  'use strict';

  var GATEWAY_SCHEMA_VERSION = '2.4';

  var CONTEXT_LEVELS = ['todos', 'cliente', 'planta', 'area', 'proceso', 'activo'];

  var LEGACY_CONTEXT = {
    cliente_id: 'quipasur',
    planta_id: 'san_bernardo',
    area_id: 'galpon_zh780l',
    proceso_id: 'fabricacion_mangas',
    activo_id: 'zh780l-40',
    nivel: 'activo'
  };

  var DEFAULT_SOURCE = {
    tool: 'unknown_tool',
    tool_version: '0.0',
    origin_file: '',
    cliente: '',
    equipo: ''
  };

  var DEFAULT_ENVELOPE = {
    record_id: '',
    record_type: '',
    created_at: '',
    contexto: clone(LEGACY_CONTEXT),
    source: clone(DEFAULT_SOURCE),
    source_quality: {
      nivel: 'nativo',
      origen: 'unknown',
      rehydratable: false,
      faltantes: [],
      observaciones: ''
    },
    autor: '',
    estado: 'activo',
    tags: [],
    payload: {}
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function now() {
    return new Date();
  }

  function isoNow(date) {
    var d = date instanceof Date ? date : now();
    return d.toISOString();
  }

  function localDate(date) {
    var d = date instanceof Date ? date : now();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function localTime(date, withSeconds) {
    var d = date instanceof Date ? date : now();
    var base = pad(d.getHours()) + ':' + pad(d.getMinutes());
    return withSeconds ? base + ':' + pad(d.getSeconds()) : base;
  }

  function compactTimestamp(date) {
    var d = date instanceof Date ? date : now();
    return (
      d.getFullYear() +
      '-' + pad(d.getMonth() + 1) +
      '-' + pad(d.getDate()) +
      '_' + pad(d.getHours()) +
      pad(d.getMinutes()) +
      pad(d.getSeconds())
    );
  }

  function slugify(input) {
    return String(input || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase();
  }

  function normalizeContextId(value) {
    if (value === undefined || value === null || value === '') return null;
    return String(value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '') || null;
  }

  function inferContextLevel(contexto) {
    var ctx = safeObject(contexto);
    if (ctx.activo_id) return 'activo';
    if (ctx.proceso_id) return 'proceso';
    if (ctx.area_id) return 'area';
    if (ctx.planta_id) return 'planta';
    if (ctx.cliente_id) return 'cliente';
    return 'todos';
  }

  function normalizeContexto(input, options) {
    var cfg = safeObject(options);
    var explicit = input && typeof input === 'object' && !Array.isArray(input);
    var base = explicit ? input : (cfg.legacy === false ? {} : LEGACY_CONTEXT);
    var ctx = {
      cliente_id: normalizeContextId(base.cliente_id),
      planta_id: normalizeContextId(base.planta_id),
      area_id: normalizeContextId(base.area_id),
      proceso_id: normalizeContextId(base.proceso_id),
      activo_id: normalizeContextId(base.activo_id),
      nivel: normalizeContextId(base.nivel)
    };
    if (!ctx.nivel || CONTEXT_LEVELS.indexOf(ctx.nivel) === -1) {
      ctx.nivel = inferContextLevel(ctx);
    }
    return ctx;
  }

  function getContextoFromRecord(input, hints) {
    var src = safeObject(input);
    var cfg = safeObject(hints);
    var payload = safeObject(src.payload);
    return (
      src.contexto ||
      src.context ||
      payload.contexto ||
      payload.context ||
      cfg.contexto ||
      cfg.context ||
      null
    );
  }

  function validateContexto(contexto) {
    var errors = [];
    if (!contexto || typeof contexto !== 'object' || Array.isArray(contexto)) {
      errors.push('contexto debe ser object');
      return { ok: false, errors: errors };
    }
    ['cliente_id', 'planta_id', 'area_id', 'proceso_id', 'activo_id'].forEach(function (key) {
      if (contexto[key] !== null && contexto[key] !== undefined && typeof contexto[key] !== 'string') {
        errors.push(key + ' debe ser string o null');
      }
    });
    if (contexto.nivel && CONTEXT_LEVELS.indexOf(contexto.nivel) === -1) {
      errors.push('nivel invalido');
    }
    return { ok: errors.length === 0, errors: errors };
  }

  function ensureArray(value) {
    if (Array.isArray(value)) return value.filter(function (x) { return x !== undefined && x !== null && x !== ''; });
    if (value === undefined || value === null || value === '') return [];
    return [value];
  }

  function uniqueArray(items) {
    return Array.from(new Set(ensureArray(items).map(function (x) { return String(x).trim(); }).filter(Boolean)));
  }

  function safeObject(value) {
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }

  function mergeObjects(base, extra) {
    var out = clone(safeObject(base));
    Object.keys(safeObject(extra)).forEach(function (key) {
      out[key] = extra[key];
    });
    return out;
  }

  function buildRecordId(recordType, options) {
    var cfg = safeObject(options);
    var prefix = slugify(recordType || cfg.prefix || 'record');
    var refDate = cfg.date instanceof Date ? cfg.date : now();
    var stamp = compactTimestamp(refDate);
    var suffix = cfg.suffix ? '_' + slugify(cfg.suffix) : '';
    return prefix + '_' + stamp + suffix;
  }

  function buildEnvelope(recordType, payload, options) {
    var cfg = safeObject(options);
    var source = mergeObjects(DEFAULT_SOURCE, cfg.source);
    var sourceQuality = mergeObjects(DEFAULT_ENVELOPE.source_quality, cfg.source_quality);
    var payloadObj = clone(safeObject(payload));
    var contexto = normalizeContexto(cfg.contexto || payloadObj.contexto || cfg.context || payloadObj.context);
    sourceQuality.faltantes = uniqueArray(sourceQuality.faltantes);
    sourceQuality.rehydratable = !!sourceQuality.rehydratable;
    var createdAt = cfg.created_at || isoNow(cfg.date);
    return {
      schema_version: GATEWAY_SCHEMA_VERSION,
      record_id: cfg.record_id || buildRecordId(recordType, cfg),
      record_type: String(recordType || '').trim(),
      created_at: createdAt,
      contexto: contexto,
      source: source,
      source_quality: sourceQuality,
      autor: String(cfg.autor || '').trim(),
      estado: String(cfg.estado || 'activo').trim() || 'activo',
      tags: uniqueArray(cfg.tags),
      payload: payloadObj
    };
  }

  function validateEnvelope(record) {
    var errors = [];
    var rec = safeObject(record);

    if (!rec.record_id) errors.push('record_id faltante');
    if (!rec.record_type) errors.push('record_type faltante');
    if (!rec.created_at) errors.push('created_at faltante');
    if (rec.contexto !== undefined) {
      var contextValidation = validateContexto(normalizeContexto(rec.contexto, { legacy: false }));
      if (!contextValidation.ok) errors = errors.concat(contextValidation.errors);
    }
    if (!rec.source || typeof rec.source !== 'object') errors.push('source faltante');
    if (!rec.source_quality || typeof rec.source_quality !== 'object') errors.push('source_quality faltante');
    if (!Array.isArray(rec.tags)) errors.push('tags debe ser array');
    if (!rec.payload || typeof rec.payload !== 'object' || Array.isArray(rec.payload)) errors.push('payload debe ser object');

    return {
      ok: errors.length === 0,
      errors: errors
    };
  }

  function normalizeCommonRecord(input, hints) {
    var src = safeObject(input);
    var cfg = safeObject(hints);
    var source = mergeObjects(DEFAULT_SOURCE, src.source || {});
    if (!source.tool && cfg.tool) source.tool = cfg.tool;

    var recordType = src.record_type || cfg.record_type || inferRecordType(src);
    var autor = src.autor || src.responsable || src.operador || '';
    var estado = src.estado || 'activo';
    var tags = uniqueArray(src.tags || src.etiquetas);
    var payload = clone(safeObject(src.payload));
    var contexto = normalizeContexto(getContextoFromRecord(src, cfg));
    var sourceQuality = mergeObjects(DEFAULT_ENVELOPE.source_quality, src.source_quality || {});

    if (!Object.keys(payload).length) {
      payload = normalizeLegacyPayload(src, recordType);
    }

    return buildEnvelope(recordType, payload, {
      record_id: src.record_id || src.id || buildRecordId(recordType, { suffix: cfg.suffix }),
      created_at: src.created_at || src.timestamp || isoNow(),
      autor: autor,
      estado: estado,
      tags: tags,
      contexto: contexto,
      source_quality: mergeObjects(sourceQuality, {
        origen: sourceQuality.origen || cfg.origen || 'legacy_normalized',
        nivel: sourceQuality.nivel || cfg.nivel || 'parcial',
        rehydratable: !!sourceQuality.rehydratable,
        faltantes: uniqueArray(sourceQuality.faltantes),
        observaciones: sourceQuality.observaciones || ''
      }),
      source: mergeObjects(source, {
        origin_file: source.origin_file || src.origin_file || src.archivo || '',
        cliente: source.cliente || src.cliente || cfg.cliente || '',
        equipo: source.equipo || src.equipo || cfg.equipo || '',
        tool: source.tool || cfg.tool || 'unknown_tool',
        tool_version: source.tool_version || cfg.tool_version || ''
      })
    });
  }

  function inferRecordType(src) {
    if (src.turno !== undefined || src.segmentos || src.pallets) return 'produccion_turno';
    if (src.procedimiento_id || src.pasos) return 'procedimiento';
    if (src.criticidad || src.descripcion || src.tipo || src.categoria) return 'bitacora_nota';
    return 'registro_generico';
  }

  function normalizeLegacyPayload(src, recordType) {
    if (recordType === 'produccion_turno') {
      return {
        fecha: src.fecha || '',
        turno: src.turno || '',
        tipo_turno: src.tipo_turno || '',
        ventana_operativa: safeObject(src.ventana_operativa),
        resumen: {
          kg_base: toNumber(src.kg_base),
          kg_mezcla: toNumber(src.kg_mezcla),
          kg_fabricado: toNumber(src.kg_fabricado),
          kg_scrap: toNumber(src.kg_scrap),
          kg_no_utilizado: toNumber(src.kg_no_utilizado || src.kg_perdida),
          total_mangas: toNumber(src.total_mangas)
        },
        segmentos: ensureArray(src.segmentos),
        lotes: ensureArray(src.lotes),
        pallets: ensureArray(src.pallets),
        eventos: ensureArray(src.eventos),
        insumos: ensureArray(src.insumos),
        nota_turno: src.nota_turno || src.descripcion || ''
      };
    }

    if (recordType === 'procedimiento') {
      return {
        procedimiento_id: src.procedimiento_id || src.id || '',
        titulo: src.titulo || '',
        codigo: src.codigo || '',
        version: src.version || '',
        equipo: src.equipo || '',
        objetivo: src.objetivo || '',
        alcance: src.alcance || '',
        pasos: ensureArray(src.pasos),
        epp: ensureArray(src.epp),
        relaciones: mergeObjects({ evento_id: null, bitacora_id: null, rcm_id: null }, src.relaciones),
        adjuntos: {
          imagenes: ensureArray(src.imagenes || (src.adjuntos || {}).imagenes),
          archivos: ensureArray(src.archivos || (src.adjuntos || {}).archivos)
        }
      };
    }

    return {
      fecha: src.fecha || localDate(),
      hora: src.hora || localTime(null, false),
      tipo: src.tipo || 'observacion',
      categoria: src.categoria || 'PRODUCCION',
      criticidad: src.criticidad || '',
      descripcion: src.descripcion || src.texto || src.mensaje || '',
      impacto: uniqueArray(src.impacto),
      equipo_contexto: src.equipo_contexto || src.equipo || '',
      origen_captura: src.origen_captura || src.origen || '',
      etiquetas: uniqueArray(src.etiquetas || src.tags),
      adjuntos: {
        imagenes: ensureArray((src.adjuntos || {}).imagenes || src.fotos || src.imagenes),
        archivos: ensureArray((src.adjuntos || {}).archivos || src.archivos)
      },
      relaciones: mergeObjects({ evento_id: null, procedimiento_id: null, rcm_id: null }, src.relaciones)
    };
  }

  function toNumber(value) {
    var n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function createFileName(record, extension) {
    var rec = safeObject(record);
    var ext = extension || 'json';
    var id = rec.record_id || buildRecordId(rec.record_type || 'record');
    return id + '.' + ext.replace(/^\./, '');
  }

  var api = {
    version: GATEWAY_SCHEMA_VERSION,
    DEFAULT_ENVELOPE: clone(DEFAULT_ENVELOPE),
    LEGACY_CONTEXT: clone(LEGACY_CONTEXT),
    CONTEXT_LEVELS: CONTEXT_LEVELS.slice(),
    clone: clone,
    now: now,
    isoNow: isoNow,
    localDate: localDate,
    localTime: localTime,
    compactTimestamp: compactTimestamp,
    slugify: slugify,
    normalizeContexto: normalizeContexto,
    validateContexto: validateContexto,
    ensureArray: ensureArray,
    uniqueArray: uniqueArray,
    buildRecordId: buildRecordId,
    buildEnvelope: buildEnvelope,
    validateEnvelope: validateEnvelope,
    normalizeCommonRecord: normalizeCommonRecord,
    normalizeLegacyPayload: normalizeLegacyPayload,
    createFileName: createFileName
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  global.ZalinelGatewayCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
