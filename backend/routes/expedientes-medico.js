const express = require('express');
const { authenticateToken } = require('./auth');
const router = express.Router();

// ─── Helper: obtener nombre del médico con título ─────────────────────────────
async function getNombreMedico(pool, id) {
  const r = await pool.query(
    'SELECT nombre_completo FROM Medicos WHERE id = $1',
    [id]
  );
  if (r.rows.length === 0) return 'Dr. Desconocido';
  return 'Dr. ' + r.rows[0].nombre_completo;
}

// ─── Helper: guardar snapshot en historial ────────────────────────────────────
async function guardarHistorial(pool, { id_expediente, id_paciente, id_medico,
  alergias, antecedentes_patologicos, antecedentes_familiares,
  notas_adicionales, usuario_actualizacion }) {
  await pool.query(
    `INSERT INTO Historial_Expedientes
     (id_expediente, id_paciente, id_medico,
      alergias, antecedentes_patologicos, antecedentes_familiares,
      notas_adicionales, usuario_actualizacion)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [id_expediente, id_paciente, id_medico,
     alergias || null, antecedentes_patologicos || null,
     antecedentes_familiares || null, notas_adicionales || null,
     usuario_actualizacion]
  );
}

// ─── GET expedientes del paciente (app paciente) ──────────────────────────────
router.get('/', authenticateToken, async (req, res) => {
  try {
    const result = await req.pool.query(
      `SELECT e.*, m.nombre_completo as medico
       FROM Expedientes_clinicos e
       JOIN Medicos m ON e.id_medico_responsable = m.id
       WHERE e.id_paciente = $1
       ORDER BY e.fecha_actualizacion DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error obteniendo expedientes:', error);
    res.status(500).json({ error: 'Error al obtener expedientes' });
  }
});

// ─── POST crear o actualizar expediente (app paciente) ───────────────────────
router.post('/', authenticateToken, async (req, res) => {
  const { alergias, antecedentes_patologicos, antecedentes_familiares, id_medico_responsable, notas_adicionales } = req.body;

  try {
    const nombreMedico = await getNombreMedico(req.pool, req.user.id);

    const existing = await req.pool.query(
      'SELECT id FROM Expedientes_clinicos WHERE id_paciente = $1',
      [req.user.id]
    );

    let result;
    if (existing.rows.length > 0) {
      result = await req.pool.query(
        `UPDATE Expedientes_clinicos 
         SET alergias = $1, antecedentes_patologicos = $2, antecedentes_familiares = $3,
             id_medico_responsable = $4, notas_adicionales = $5, usuario_actualizacion = $6
         WHERE id_paciente = $7
         RETURNING *`,
        [alergias, antecedentes_patologicos, antecedentes_familiares, id_medico_responsable, notas_adicionales, nombreMedico, req.user.id]
      );
    } else {
      result = await req.pool.query(
        `INSERT INTO Expedientes_clinicos 
         (id_paciente, alergias, antecedentes_patologicos, antecedentes_familiares, id_medico_responsable, notas_adicionales, usuario_actualizacion)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [req.user.id, alergias, antecedentes_patologicos, antecedentes_familiares, id_medico_responsable, notas_adicionales, nombreMedico]
      );
    }

    res.json({
      message: 'Expediente guardado exitosamente',
      expediente: result.rows[0]
    });
  } catch (error) {
    console.error('Error guardando expediente:', error);
    res.status(500).json({ error: 'Error al guardar expediente' });
  }
});

// ─── GET recetas/prescripciones del paciente ─────────────────────────────────
router.get('/prescripciones', authenticateToken, async (req, res) => {
  try {
    const result = await req.pool.query(
      `SELECT r.*, m.nombre_completo as medico,
              dr.dosis, dr.frecuencia, dr.duracion, dr.indicaciones,
              inv.nombre_medicamento
       FROM Recetas_medicas r
       JOIN Medicos m ON r.id_medico = m.id
       JOIN Detalle_Receta dr ON dr.id_receta = r.id
       JOIN Inventario_medicamentos inv ON dr.id_medicamento = inv.id
       WHERE r.id_paciente = $1 AND r.valida_hasta >= CURRENT_DATE
       ORDER BY r.fecha_emision DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error obteniendo prescripciones:', error);
    res.status(500).json({ error: 'Error al obtener prescripciones' });
  }
});

// ─── GET historial médico completo del paciente ───────────────────────────────
router.get('/historial', authenticateToken, async (req, res) => {
  try {
    const result = await req.pool.query(
      `SELECT h.*, m.nombre_completo as medico, c.fecha_cita, c.motivo_consulta, c.diagnostico
       FROM Historial_Medico_Paciente h
       JOIN Medicos m ON h.id_medico = m.id
       JOIN Citas c ON h.id_cita = c.id
       WHERE h.id_paciente = $1
       ORDER BY h.fecha_consulta DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error obteniendo historial:', error);
    res.status(500).json({ error: 'Error al obtener historial médico' });
  }
});

// ─── GET expediente de un paciente específico (médicos) ───────────────────────
router.get('/paciente/:id_paciente', authenticateToken, async (req, res) => {
  const { id_paciente } = req.params;
  try {
    const result = await req.pool.query(
      `SELECT e.*, m.nombre_completo AS medico_responsable
       FROM Expedientes_clinicos e
       JOIN Medicos m ON e.id_medico_responsable = m.id
       WHERE e.id_paciente = $1
       ORDER BY e.fecha_actualizacion DESC
       LIMIT 1`,
      [id_paciente]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Sin expediente registrado para este paciente' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error obteniendo expediente del paciente:', error);
    res.status(500).json({ error: 'Error al obtener expediente' });
  }
});

// ─── PUT actualizar expediente por ID (médicos) — GUARDA EN HISTORIAL ─────────
router.put('/:id', authenticateToken, async (req, res) => {
  const { id } = req.params;
  const { alergias, antecedentes_patologicos, antecedentes_familiares, notas_adicionales } = req.body;
  try {
    const nombreMedico = await getNombreMedico(req.pool, req.user.id);

    const result = await req.pool.query(
      `UPDATE Expedientes_clinicos
       SET alergias                 = COALESCE($1, alergias),
           antecedentes_patologicos = COALESCE($2, antecedentes_patologicos),
           antecedentes_familiares  = COALESCE($3, antecedentes_familiares),
           notas_adicionales        = COALESCE($4, notas_adicionales),
           id_medico_responsable    = $5,
           usuario_actualizacion    = $6
       WHERE id = $7
       RETURNING *`,
      [alergias||null, antecedentes_patologicos||null, antecedentes_familiares||null,
       notas_adicionales||null, req.user.id, nombreMedico, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Expediente no encontrado' });
    }

    const exp = result.rows[0];

    // ✅ Guardar snapshot en historial
    await guardarHistorial(req.pool, {
      id_expediente:            exp.id,
      id_paciente:              exp.id_paciente,
      id_medico:                req.user.id,
      alergias:                 exp.alergias,
      antecedentes_patologicos: exp.antecedentes_patologicos,
      antecedentes_familiares:  exp.antecedentes_familiares,
      notas_adicionales:        exp.notas_adicionales,
      usuario_actualizacion:    nombreMedico,
    });

    res.json({ message: 'Expediente actualizado exitosamente', expediente: exp });
  } catch (error) {
    console.error('Error actualizando expediente:', error);
    res.status(500).json({ error: 'Error al actualizar expediente' });
  }
});

// ─── POST crear expediente para un paciente (médicos) — GUARDA EN HISTORIAL ───
router.post('/medico', authenticateToken, async (req, res) => {
  const { id_paciente, alergias, antecedentes_patologicos, antecedentes_familiares, notas_adicionales } = req.body;
  if (!id_paciente) {
    return res.status(400).json({ error: 'id_paciente es requerido' });
  }
  try {
    const nombreMedico = await getNombreMedico(req.pool, req.user.id);

    const result = await req.pool.query(
      `INSERT INTO Expedientes_clinicos
       (id_paciente, alergias, antecedentes_patologicos, antecedentes_familiares,
        id_medico_responsable, notas_adicionales, usuario_actualizacion)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [id_paciente, alergias||null, antecedentes_patologicos||null,
       antecedentes_familiares||null, req.user.id, notas_adicionales||null, nombreMedico]
    );

    const exp = result.rows[0];

    // ✅ Guardar snapshot inicial en historial (creación)
    await guardarHistorial(req.pool, {
      id_expediente:            exp.id,
      id_paciente:              exp.id_paciente,
      id_medico:                req.user.id,
      alergias:                 exp.alergias,
      antecedentes_patologicos: exp.antecedentes_patologicos,
      antecedentes_familiares:  exp.antecedentes_familiares,
      notas_adicionales:        exp.notas_adicionales,
      usuario_actualizacion:    nombreMedico,
    });

    res.status(201).json({ message: 'Expediente creado exitosamente', expediente: exp });
  } catch (error) {
    console.error('Error creando expediente (médico):', error);
    res.status(500).json({ error: 'Error al crear expediente' });
  }
});

// ─── GET historial de modificaciones de expedientes — por médico ──────────────
// Devuelve los últimos pacientes que este médico ha modificado
router.get('/historial-modificaciones/recientes', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden acceder' });
  }

  try {
    // Últimos pacientes modificados por este médico (sin repetir paciente)
    const result = await req.pool.query(
      `SELECT DISTINCT ON (h.id_paciente)
              h.id_paciente,
              p.nombre_completo AS nombre_paciente,
              h.fecha_modificacion AS ultima_modificacion,
              COUNT(h.id) OVER (PARTITION BY h.id_paciente) AS total_versiones
       FROM Historial_Expedientes h
       JOIN Pacientes p ON h.id_paciente = p.id
       WHERE h.id_medico = $1
       ORDER BY h.id_paciente, h.fecha_modificacion DESC`,
      [req.user.id]
    );

    // Reordenar por la última modificación más reciente
    const rows = result.rows.sort(
      (a, b) => new Date(b.ultima_modificacion) - new Date(a.ultima_modificacion)
    );

    res.json(rows);
  } catch (error) {
    console.error('Error obteniendo historial reciente:', error);
    res.status(500).json({ error: 'Error al obtener historial de modificaciones' });
  }
});

// ─── GET versiones del expediente de un paciente — por médico ─────────────────
router.get('/historial-modificaciones/versiones/:id_paciente', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden acceder' });
  }

  const { id_paciente } = req.params;
  const { fecha } = req.query; // opcional: filtrar por fecha DD/MM/AAAA

  try {
    let query = `
      SELECT h.id, h.fecha_modificacion,
             h.alergias, h.antecedentes_patologicos, h.antecedentes_familiares,
             h.notas_adicionales, h.usuario_actualizacion,
             p.nombre_completo AS nombre_paciente
      FROM Historial_Expedientes h
      JOIN Pacientes p ON h.id_paciente = p.id
      WHERE h.id_paciente = $1 AND h.id_medico = $2
    `;
    const params = [id_paciente, req.user.id];

    if (fecha) {
      // Filtrar por fecha DD/MM/AAAA
      const partes = fecha.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (partes) {
        const fechaISO = `${partes[3]}-${partes[2]}-${partes[1]}`;
        query += ` AND DATE(h.fecha_modificacion AT TIME ZONE 'America/Mexico_City') = $3`;
        params.push(fechaISO);
      }
    }

    query += ' ORDER BY h.fecha_modificacion DESC';

    const result = await req.pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error obteniendo versiones:', error);
    res.status(500).json({ error: 'Error al obtener versiones' });
  }
});

// ─── GET una versión específica del historial ─────────────────────────────────
router.get('/historial-modificaciones/version/:id_historial', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden acceder' });
  }

  const { id_historial } = req.params;

  try {
    const result = await req.pool.query(
      `SELECT h.*, p.nombre_completo AS nombre_paciente,
              p.fecha_nacimiento, p.genero, p.telefono, p.email,
              p.direccion, p.curp, p.contacto_emergencia_nombre,
              p.contacto_emergencia_telefono
       FROM Historial_Expedientes h
       JOIN Pacientes p ON h.id_paciente = p.id
       WHERE h.id = $1 AND h.id_medico = $2`,
      [id_historial, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Versión no encontrada' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error obteniendo versión:', error);
    res.status(500).json({ error: 'Error al obtener la versión' });
  }
});

module.exports = router;
