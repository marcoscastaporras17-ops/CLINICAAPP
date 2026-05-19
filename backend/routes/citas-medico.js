const express = require('express');
const { authenticateToken } = require('./auth');
const router = express.Router();

// ── Citas del médico para HOY ──
router.get('/hoy', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Solo médicos pueden acceder' });
  }

  try {
    const result = await req.pool.query(
      `SELECT
         c.id,
         c.fecha_cita,
         c.motivo_consulta,
         c.estatus,
         c.tipo_cita,
         c.duracion_minutos,
         c.diagnostico,
         c.notas_adicionales,
         p.id              AS id_paciente,
         p.nombre_completo AS nombre_paciente,
         p.fecha_nacimiento,
         p.telefono,
         p.genero
       FROM Citas c
       JOIN Pacientes p ON c.id_paciente = p.id
       WHERE c.id_medico = $1
         AND DATE(c.fecha_cita AT TIME ZONE 'America/Mexico_City') = CURRENT_DATE
         AND c.estatus NOT IN ('cancelada', 'no_asistio')
       ORDER BY c.fecha_cita ASC`,
      [req.user.id]
    );

    const citas = result.rows.map(c => {
      // Calcular edad
      const hoy = new Date();
      const nac = new Date(c.fecha_nacimiento);
      let edad = hoy.getFullYear() - nac.getFullYear();
      const m = hoy.getMonth() - nac.getMonth();
      if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad--;

      // Hora inicio y fin en formato HH:MM
      const inicio = new Date(c.fecha_cita).toLocaleTimeString('es-MX', {
        timeZone: 'America/Mexico_City',
        hour: '2-digit', minute: '2-digit', hour12: false
      });
      const fin = new Date(new Date(c.fecha_cita).getTime() + c.duracion_minutos * 60000)
        .toLocaleTimeString('es-MX', {
          timeZone: 'America/Mexico_City',
          hour: '2-digit', minute: '2-digit', hour12: false
        });

      return {
        id:              c.id,
        id_paciente:     c.id_paciente,
        nombre_paciente: c.nombre_paciente,
        edad:            edad,
        genero:          c.genero,
        telefono:        c.telefono,
        motivo:          c.motivo_consulta,
        diagnostico:     c.diagnostico || null,
        notas:           c.notas_adicionales || null,
        estatus:         c.estatus,
        tipo_cita:       c.tipo_cita,
        hora_inicio:     inicio,
        hora_fin:        fin,
        hora_display:    `${inicio} – ${fin}`,
        fecha_cita:      c.fecha_cita
      };
    });

    res.json(citas);
  } catch (error) {
    console.error('Error obteniendo citas del día:', error);
    res.status(500).json({ error: 'Error al obtener la agenda' });
  }
});

// ── Todas las citas del día (todos los médicos) ──
router.get('/hoy-todos', authenticateToken, async (req, res) => {
  try {
    const result = await req.pool.query(
      `SELECT
         c.id,
         c.fecha_cita,
         c.motivo_consulta,
         c.estatus,
         c.tipo_cita,
         c.duracion_minutos,
         c.diagnostico,
         c.notas_adicionales,
         p.id              AS id_paciente,
         p.nombre_completo AS nombre_paciente,
         p.fecha_nacimiento,
         p.telefono,
         p.genero,
         m.nombre_completo AS nombre_doctor
       FROM Citas c
       JOIN Pacientes p ON c.id_paciente = p.id
       JOIN Medicos   m ON c.id_medico   = m.id
       WHERE DATE(c.fecha_cita AT TIME ZONE 'America/Mexico_City') = CURRENT_DATE
         AND c.estatus NOT IN ('cancelada', 'no_asistio')
       ORDER BY c.fecha_cita ASC`
    );

    const citas = result.rows.map(c => {
      const hoy = new Date();
      const nac = new Date(c.fecha_nacimiento);
      let edad = hoy.getFullYear() - nac.getFullYear();
      const mes = hoy.getMonth() - nac.getMonth();
      if (mes < 0 || (mes === 0 && hoy.getDate() < nac.getDate())) edad--;

      const inicio = new Date(c.fecha_cita).toLocaleTimeString('es-MX', {
        timeZone: 'America/Mexico_City',
        hour: '2-digit', minute: '2-digit', hour12: false
      });
      const fin = new Date(new Date(c.fecha_cita).getTime() + c.duracion_minutos * 60000)
        .toLocaleTimeString('es-MX', {
          timeZone: 'America/Mexico_City',
          hour: '2-digit', minute: '2-digit', hour12: false
        });

      return {
        id:              c.id,
        id_paciente:     c.id_paciente,
        nombre_paciente: c.nombre_paciente,
        nombre_doctor:   c.nombre_doctor,
        edad:            edad,
        genero:          c.genero,
        telefono:        c.telefono,
        motivo:          c.motivo_consulta,
        diagnostico:     c.diagnostico || null,
        notas:           c.notas_adicionales || null,
        estatus:         c.estatus,
        tipo_cita:       c.tipo_cita,
        hora_inicio:     inicio,
        hora_fin:        fin,
        hora_display:    `${inicio} – ${fin}`,
        fecha_cita:      c.fecha_cita
      };
    });

    res.json(citas);
  } catch (error) {
    console.error('Error obteniendo agenda general:', error);
    res.status(500).json({ error: 'Error al obtener la agenda general' });
  }
});

// ── Actualizar estatus de una cita ──
router.patch('/:id/estatus', async (req, res) => {
  const { id } = req.params;
  const { estatus } = req.body;

  const estatusValidos = ['completada', 'en_curso', 'cancelada', 'no_asistio', 'pendiente'];
  if (!estatus || !estatusValidos.includes(estatus)) {
    return res.status(400).json({ error: `Estatus inválido. Valores permitidos: ${estatusValidos.join(', ')}` });
  }

  try {
    const result = await req.pool.query(
      `UPDATE Citas
       SET estatus = $1
       WHERE id = $2
       RETURNING id, estatus`,
      [estatus, id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Cita no encontrada' });
    }

    res.json({ ok: true, id: result.rows[0].id, estatus: result.rows[0].estatus });
  } catch (error) {
    console.error('Error actualizando estatus de cita:', error);
    res.status(500).json({ error: 'Error al actualizar el estatus de la cita' });
  }
});

module.exports = router;
