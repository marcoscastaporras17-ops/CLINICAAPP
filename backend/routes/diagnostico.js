const express = require('express');
const { authenticateToken } = require('./auth');
const router = express.Router();

// ── Buscar cita por id_paciente + fecha_cita (para médico) ──
router.get('/buscar-cita', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden acceder' });
  }

  const { id_paciente, fecha } = req.query;

  if (!id_paciente || !fecha) {
    return res.status(400).json({ error: 'id_paciente y fecha son requeridos' });
  }

  try {
    // Convertir DD/MM/AAAA HH:MM → AAAA-MM-DD HH:MM (igual que recetas.js)
    const partes = fecha.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/);
    if (!partes) {
      return res.status(400).json({ error: 'Formato de fecha inválido. Usa DD/MM/AAAA HH:MM' });
    }
    const fechaISO = `${partes[3]}-${partes[2]}-${partes[1]} ${partes[4]}:${partes[5]}`;

    const result = await req.pool.query(
      `SELECT c.id, c.id_paciente, c.id_medico, c.fecha_cita, c.motivo_consulta,
              c.diagnostico, c.sintomas, c.tratamiento, c.estatus,
              p.nombre_completo AS nombre_paciente,
              EXTRACT(YEAR FROM AGE(p.fecha_nacimiento))::int AS edad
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
      edad:            cita.edad ? cita.edad + ' años' : '—',
      motivo:          cita.motivo_consulta,
      diagnostico:     cita.diagnostico  || '',
      sintomas:        cita.sintomas     || '',
      tratamiento:     cita.tratamiento  || '',
      fecha_cita:      cita.fecha_cita,
      estatus:         cita.estatus
    });
  } catch (error) {
    console.error('Error buscando cita:', error);
    res.status(500).json({ error: 'Error al buscar la consulta' });
  }
});

// ── Registrar diagnóstico en la cita ──
router.put('/:id_cita', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden registrar diagnósticos' });
  }

  const { id_cita } = req.params;
  const { diagnostico, sintomas, tratamiento } = req.body;

  if (!diagnostico && !sintomas && !tratamiento) {
    return res.status(400).json({ error: 'Proporciona al menos un campo' });
  }

  try {
    // Verificar que la cita existe (sin restringir por médico, igual que recetas.js)
    const check = await req.pool.query(
      `SELECT id FROM Citas WHERE id = $1`,
      [id_cita]
    );

    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'Cita no encontrada' });
    }

    // Actualizar diagnóstico en la cita
    await req.pool.query(
      `UPDATE Citas
       SET diagnostico = COALESCE($1, diagnostico),
           sintomas    = COALESCE($2, sintomas),
           tratamiento = COALESCE($3, tratamiento),
           estatus     = 'completada'
       WHERE id = $4`,
      [diagnostico || null, sintomas || null, tratamiento || null, id_cita]
    );

    // Notificar al paciente (igual que recetas.js con notificaciones)
    await req.pool.query(
      `INSERT INTO Notificaciones (id_paciente, id_medico, titulo, mensaje, tipo)
       SELECT id_paciente, $2, 'Diagnóstico registrado',
              'El médico ha registrado tu diagnóstico.', 'diagnostico'
       FROM Citas WHERE id = $1`,
      [id_cita, req.user.id]
    );

    res.json({ message: 'Diagnóstico registrado correctamente' });
  } catch (error) {
    console.error('Error registrando diagnóstico:', error);
    res.status(500).json({ error: 'Error al registrar el diagnóstico' });
  }
});

module.exports = router;
