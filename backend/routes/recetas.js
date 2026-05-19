const express = require('express');
const { authenticateToken } = require('./auth');
const router = express.Router();

// ── Obtener recetas del paciente autenticado ──
router.get('/mis-recetas', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'paciente') {
    return res.status(403).json({ error: 'Solo pacientes pueden acceder' });
  }

  try {
    const result = await req.pool.query(
      `SELECT
         r.id,
         r.id_cita,
         r.id_paciente,
         r.fecha_emision,
         r.instrucciones_generales,
         r.valida_hasta,
         c.diagnostico,
         p.nombre_completo AS nombre_paciente,
         m.nombre_completo AS nombre_medico,
         m.cedula_profesional AS cedula_medico,
         m.especialidad    AS especialidad_medico,
         JSON_AGG(
           JSON_BUILD_OBJECT(
             'nombre_medicamento', inv.nombre_medicamento,
             'dosis',             dr.dosis,
             'frecuencia',        dr.frecuencia,
             'duracion',          dr.duracion,
             'indicaciones',      dr.indicaciones
           ) ORDER BY dr.id
         ) AS medicamentos
       FROM Recetas_medicas r
       JOIN Citas c          ON r.id_cita    = c.id
       JOIN Pacientes p      ON r.id_paciente = p.id
       JOIN Medicos m         ON r.id_medico  = m.id
       JOIN Detalle_Receta dr ON dr.id_receta = r.id
       JOIN Inventario_medicamentos inv ON dr.id_medicamento = inv.id
       WHERE r.id_paciente = $1
       GROUP BY r.id, r.id_cita, r.id_paciente, r.fecha_emision, r.instrucciones_generales,
                r.valida_hasta, c.diagnostico, p.nombre_completo,
                m.nombre_completo, m.cedula_profesional, m.especialidad
       ORDER BY r.fecha_emision DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error obteniendo recetas del paciente:', error);
    res.status(500).json({ error: 'Error al obtener recetas' });
  }
});

// ── Buscar cita por id_paciente + fecha_cita (para médico) ──
router.get('/buscar-cita', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden acceder' });
  }

  const { id_paciente, fecha } = req.query;
  // fecha viene como DD/MM/AAAA HH:MM → convertir a timestamp

  if (!id_paciente || !fecha) {
    return res.status(400).json({ error: 'id_paciente y fecha son requeridos' });
  }

  try {
    // Convertir DD/MM/AAAA HH:MM → AAAA-MM-DD HH:MM
    const partes = fecha.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/);
    if (!partes) {
      return res.status(400).json({ error: 'Formato de fecha inválido. Usa DD/MM/AAAA HH:MM' });
    }
    const fechaISO = `${partes[3]}-${partes[2]}-${partes[1]} ${partes[4]}:${partes[5]}`;

    const result = await req.pool.query(
      `SELECT c.id, c.id_paciente, c.id_medico, c.fecha_cita, c.motivo_consulta, c.diagnostico, c.estatus,
              p.nombre_completo AS nombre_paciente
       FROM Citas c
       JOIN Pacientes p ON c.id_paciente = p.id
       WHERE c.id_paciente = $1
         AND TO_CHAR(c.fecha_cita, 'YYYY-MM-DD HH24:MI') = $2`,
      [id_paciente, fechaISO.slice(0, 16)]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'No se encontró la consulta con esos datos' });
    }

    const cita = result.rows[0];
    res.json({
      id_cita:         cita.id,
      id_paciente:     cita.id_paciente,
      nombre_paciente: cita.nombre_paciente,
      diagnostico:     cita.diagnostico || 'Sin diagnóstico registrado',
      fecha_cita:      cita.fecha_cita,
      motivo:          cita.motivo_consulta,
      estatus:         cita.estatus
    });
  } catch (error) {
    console.error('Error buscando cita:', error);
    res.status(500).json({ error: 'Error al buscar la consulta' });
  }
});


// ── Registrar receta + detalle ──
router.post('/', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden registrar recetas' });
  }

  const {
    id_cita,
    id_paciente,
    instrucciones_generales,
    valida_hasta,        // AAAA-MM-DD
    medicamentos         // array: [{ nombre, dosis, frecuencia, duracion, indicaciones }]
  } = req.body;

  if (!id_cita || !id_paciente || !valida_hasta || !medicamentos || medicamentos.length === 0) {
    return res.status(400).json({ error: 'Faltan campos obligatorios' });
  }

  const client = await req.pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Insertar en Recetas_medicas
    const recetaResult = await client.query(
      `INSERT INTO Recetas_medicas
         (id_cita, id_paciente, id_medico, instrucciones_generales, valida_hasta)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [id_cita, id_paciente, req.user.id, instrucciones_generales || null, valida_hasta]
    );
    const id_receta = recetaResult.rows[0].id;

    // 2. Por cada medicamento, buscar en inventario e insertar en Detalle_Receta
    for (const med of medicamentos) {
      // Buscar medicamento en inventario (búsqueda flexible por nombre)
      const invResult = await client.query(
        `SELECT id FROM Inventario_medicamentos
         WHERE LOWER(nombre_medicamento) LIKE LOWER($1) AND estatus = 'disponible'
         LIMIT 1`,
        [`%${med.nombre}%`]
      );

      if (invResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({
          error: `Medicamento "${med.nombre}" no encontrado en inventario o sin stock disponible`
        });
      }

      const id_medicamento = invResult.rows[0].id;

      await client.query(
        `INSERT INTO Detalle_Receta
           (id_receta, id_medicamento, dosis, frecuencia, duracion, indicaciones)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [id_receta, id_medicamento, med.dosis, med.frecuencia, med.duracion || null, med.indicaciones || null]
      );
    }

    // 3. Notificar al paciente
    await client.query(
      `INSERT INTO Notificaciones (id_paciente, id_medico, titulo, mensaje, tipo)
       VALUES ($1, $2, $3, $4, $5)`,
      [id_paciente, req.user.id, 'Nueva receta médica', 'Se ha registrado una nueva prescripción para ti.', 'receta']
    );

    await client.query('COMMIT');

    res.status(201).json({
      message: 'Prescripción registrada exitosamente',
      id_receta
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error registrando receta:', error);
    res.status(500).json({ error: 'Error al registrar la prescripción' });
  } finally {
    client.release();
  }
});


// ── Buscar citas con diagnóstico de este médico para un paciente ──
router.get('/citas-con-diagnostico/:id_paciente', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden acceder' });
  }
  const { id_paciente } = req.params;
  try {
    const result = await req.pool.query(
      `SELECT
         c.id          AS id_cita,
         c.id_paciente,
         c.fecha_cita,
         c.motivo_consulta,
         c.diagnostico,
         c.sintomas,
         c.tratamiento,
         c.estatus,
         p.nombre_completo AS nombre_paciente,
         p.fecha_nacimiento,
         -- Calcular edad
         DATE_PART('year', AGE(p.fecha_nacimiento)) AS edad
       FROM Citas c
       JOIN Pacientes p ON c.id_paciente = p.id
       WHERE c.id_paciente = $1
         AND c.id_medico   = $2
         AND c.diagnostico IS NOT NULL
         AND c.diagnostico <> ''
         AND c.estatus NOT IN ('cancelada', 'no_asistio')
       ORDER BY c.fecha_cita DESC`,
      [id_paciente, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'No se encontraron citas con diagnóstico registrado para este paciente con este médico'
      });
    }

    res.json(result.rows);
  } catch (error) {
    console.error('Error buscando citas con diagnóstico:', error);
    res.status(500).json({ error: 'Error al buscar citas' });
  }
});

// ── Obtener nombres de medicamentos disponibles (para autocompletar) ──
router.get('/medicamentos-disponibles', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden acceder' });
  }
  try {
    const result = await req.pool.query(
      `SELECT id, nombre_medicamento, stock_actual
       FROM Inventario_medicamentos
       WHERE estatus = 'disponible' AND stock_actual > 0
       ORDER BY nombre_medicamento`
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error obteniendo medicamentos:', error);
    res.status(500).json({ error: 'Error al obtener medicamentos' });
  }
});

module.exports = router;
