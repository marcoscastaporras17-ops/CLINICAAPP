const express = require('express');
const { authenticateToken } = require('./auth');
const router = express.Router();

// ── Buscar cita por id_paciente + fecha_cita ──
router.get('/buscar-cita', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden acceder' });
  }

  const { id_paciente, fecha } = req.query;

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
      `SELECT c.id, c.id_paciente, c.id_medico, c.fecha_cita,
              c.motivo_consulta, c.diagnostico, c.notas_adicionales, c.estatus,
              p.nombre_completo AS nombre_paciente,
              EXTRACT(YEAR FROM AGE(p.fecha_nacimiento))::int AS edad,
              e.notas_adicionales AS notas_expediente, e.id AS id_expediente
       FROM Citas c
       JOIN Pacientes p ON c.id_paciente = p.id
       LEFT JOIN Expedientes_clinicos e ON e.id_paciente = c.id_paciente
       WHERE c.id_paciente = $1
         AND DATE_TRUNC('minute', c.fecha_cita AT TIME ZONE 'America/Mexico_City') = $2::timestamp`,
      [id_paciente, fechaISO.slice(0, 16)]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'No se encontró la consulta con esos datos' });
    }

    const cita = result.rows[0];
    res.json({
      id_cita:           cita.id,
      id_paciente:       cita.id_paciente,
      id_expediente:     cita.id_expediente,
      nombre_paciente:   cita.nombre_paciente,
      edad:              cita.edad ? cita.edad + ' años' : '—',
      motivo:            cita.motivo_consulta,
      diagnostico:       cita.diagnostico      || '',
      notas_adicionales: cita.notas_adicionales || '',
      fecha_cita:        cita.fecha_cita,
      estatus:           cita.estatus
    });
  } catch (error) {
    console.error('Error buscando cita:', error);
    res.status(500).json({ error: 'Error al buscar la consulta' });
  }
});

// ── Registrar nota de evolución ──
router.put('/:id_cita', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden registrar notas de evolución' });
  }

  const { id_cita } = req.params;
  const { evolucion, estado_actual, sintomas_actuales, nuevo_tratamiento } = req.body;

  if (!evolucion && !estado_actual && !sintomas_actuales && !nuevo_tratamiento) {
    return res.status(400).json({ error: 'Proporciona al menos un campo' });
  }

  try {
    const check = await req.pool.query(
      `SELECT id, id_paciente, motivo_consulta, diagnostico FROM Citas WHERE id = $1`,
      [id_cita]
    );

    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'Cita no encontrada' });
    }

    const { id_paciente, motivo_consulta, diagnostico } = check.rows[0];

    const ahora = new Date().toLocaleString('es-MX', {
      timeZone: 'America/Mexico_City',
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });

    const bloqueNota = [
      `--- NOTA DE EVOLUCIÓN [${ahora}] ---`,
      motivo_consulta   ? `MOTIVO: ${motivo_consulta}`        : null,
      diagnostico       ? `DIAGNÓSTICO: ${diagnostico}`       : null,
      evolucion         ? `EVOLUCIÓN: ${evolucion}`           : null,
      estado_actual     ? `ESTADO ACTUAL: ${estado_actual}`   : null,
      sintomas_actuales ? `SÍNTOMAS: ${sintomas_actuales}`    : null,
      nuevo_tratamiento ? `TRATAMIENTO: ${nuevo_tratamiento}` : null,
    ].filter(Boolean).join('\n');

    // 1. Actualizar notas_adicionales de la Cita (CONCATENAR)
    await req.pool.query(
      `UPDATE Citas
       SET notas_adicionales = CASE
         WHEN notas_adicionales IS NULL OR notas_adicionales = ''
           THEN $1
         ELSE notas_adicionales || E'\n\n' || $1
       END
       WHERE id = $2`,
      [bloqueNota, id_cita]
    );

    // 2. Actualizar notas_adicionales del Expediente clínico (CONCATENAR)
    await req.pool.query(
      `UPDATE Expedientes_clinicos
       SET notas_adicionales = CASE
         WHEN notas_adicionales IS NULL OR notas_adicionales = ''
           THEN $1
         ELSE notas_adicionales || E'\n\n' || $1
       END,
       fecha_actualizacion = CURRENT_TIMESTAMP,
       usuario_actualizacion = $2
       WHERE id_paciente = $3`,
      [bloqueNota, `medico_${req.user.id}`, id_paciente]
    );

    // 3. Notificar al paciente
    await req.pool.query(
      `INSERT INTO Notificaciones (id_paciente, id_medico, titulo, mensaje, tipo)
       VALUES ($1, $2, 'Nota de evolución registrada',
               'El médico ha registrado una nota de evolución en tu expediente.', 'evolucion')`,
      [id_paciente, req.user.id]
    );

    res.json({ message: 'Nota de evolución registrada correctamente' });
  } catch (error) {
    console.error('Error registrando nota de evolución:', error);
    res.status(500).json({ error: 'Error al registrar la nota de evolución' });
  }
});

module.exports = router;
