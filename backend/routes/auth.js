const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const router = express.Router();

// Middleware de autenticación
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Token no proporcionado' });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Token inválido' });
    }
    req.user = user;
    next();
  });
};

// Registro de paciente
router.post('/register',
  [
    body('nombre_completo').notEmpty().withMessage('Nombre requerido'),
    body('email').isEmail().withMessage('Email inválido'),
    body('contrasena').isLength({ min: 6 }).withMessage('Contraseña mínimo 6 caracteres'),
    body('telefono').notEmpty().withMessage('Teléfono requerido'),
    body('fecha_nacimiento').notEmpty().withMessage('Fecha de nacimiento requerida'),
    body('curp').notEmpty().withMessage('CURP requerido'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const {
      nombre_completo, email, contrasena, telefono,
      direccion, fecha_nacimiento, curp, genero,
      contacto_emergencia_nombre, contacto_emergencia_telefono
    } = req.body;

    try {
      // Verificar si el email ya existe
      const emailCheck = await req.pool.query(
        'SELECT id FROM Pacientes WHERE email = $1',
        [email]
      );
      
      if (emailCheck.rows.length > 0) {
        return res.status(400).json({ error: 'El email ya está registrado' });
      }

      // Verificar si el CURP ya existe
      const curpCheck = await req.pool.query(
        'SELECT id FROM Pacientes WHERE curp = $1',
        [curp]
      );
      
      if (curpCheck.rows.length > 0) {
        return res.status(400).json({ error: 'El CURP ya está registrado' });
      }

      // Encriptar contraseña
      const hashedPassword = await bcrypt.hash(contrasena, 10);

      // Insertar paciente
      const result = await req.pool.query(
        `INSERT INTO Pacientes 
        (contraseña, nombre_completo, telefono, email, direccion, fecha_nacimiento, genero, curp, contacto_emergencia_nombre, contacto_emergencia_telefono, estatus)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'activo')
        RETURNING id, nombre_completo, email, telefono`,
        [hashedPassword, nombre_completo, telefono, email, direccion, fecha_nacimiento, genero, curp, contacto_emergencia_nombre, contacto_emergencia_telefono]
      );

      const paciente = result.rows[0];

      // Generar token JWT
      const token = jwt.sign(
        { id: paciente.id, email: paciente.email, tipo: 'paciente' },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN }
      );

      res.status(201).json({
        message: 'Paciente registrado exitosamente',
        token,
        user: paciente
      });
    } catch (error) {
      console.error('Error en registro:', error);
      res.status(500).json({ error: 'Error al registrar paciente' });
    }
  }
);


// Registro de médico
router.post('/register-medico',
  [
    body('nombre_completo').notEmpty().withMessage('Nombre requerido'),
    body('email').isEmail().withMessage('Email inválido'),
    body('contrasena').isLength({ min: 6 }).withMessage('Contraseña mínimo 6 caracteres'),
    body('telefono').notEmpty().withMessage('Teléfono requerido'),
    body('cedula_profesional').notEmpty().withMessage('Cédula profesional requerida'),
    body('especialidad').notEmpty().withMessage('Especialidad requerida'),
    body('fecha_registro').notEmpty().withMessage('Fecha de registro requerida'),
    body('estatus').notEmpty().withMessage('Estatus requerido'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }
    const { nombre_completo, email, contrasena, telefono,
            cedula_profesional, especialidad,
            horario_atencion, numero_consultorio,
            fecha_registro, estatus } = req.body;
    try {
      const emailCheckMedico = await req.pool.query('SELECT id FROM Medicos WHERE email = $1', [email]);
      if (emailCheckMedico.rows.length > 0) return res.status(400).json({ error: 'El email ya está registrado' });
      const emailCheckPaciente = await req.pool.query('SELECT id FROM Pacientes WHERE email = $1', [email]);
      if (emailCheckPaciente.rows.length > 0) return res.status(400).json({ error: 'El email ya está registrado' });
      const cedulaCheck = await req.pool.query('SELECT id FROM Medicos WHERE cedula_profesional = $1', [cedula_profesional]);
      if (cedulaCheck.rows.length > 0) return res.status(400).json({ error: 'La cédula profesional ya está registrada' });

      const hashedPassword = await bcrypt.hash(contrasena, 10);
      const result = await req.pool.query(
        `INSERT INTO Medicos (contraseña, cedula_profesional, nombre_completo, especialidad,
           telefono, email, horario_atencion, numero_consultorio, fecha_registro, estatus)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING id, nombre_completo, email, telefono, especialidad, cedula_profesional`,
        [hashedPassword, cedula_profesional, nombre_completo, especialidad,
         telefono, email, horario_atencion||null, numero_consultorio||null, fecha_registro, estatus]
      );
      const medico = result.rows[0];
      const token = jwt.sign(
        { id: medico.id, email: medico.email, tipo: 'medico' },
        process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN }
      );
      res.status(201).json({ message: 'Médico registrado exitosamente', token, user: { ...medico, tipo: 'medico' } });
    } catch (error) {
      console.error('Error en registro de médico:', error);
      res.status(500).json({ error: 'Error al registrar médico' });
    }
  }
);

// Login
router.post('/login',
  [
    body('email').isEmail().withMessage('Email inválido'),
    body('contrasena').notEmpty().withMessage('Contraseña requerida'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, contrasena } = req.body;

    try {
      // Buscar en Pacientes
      let result = await req.pool.query(
        'SELECT id, nombre_completo, email, telefono, contraseña FROM Pacientes WHERE email = $1',
        [email]
      );

      let tipoUsuario = 'paciente';
      let usuario = result.rows[0];

      // Si no encuentra en pacientes, buscar en médicos
      if (!usuario) {
        result = await req.pool.query(
          'SELECT id, nombre_completo, email, telefono, contraseña, especialidad FROM Medicos WHERE email = $1 AND estatus = $2',
          [email, 'activo']
        );
        usuario = result.rows[0];
        tipoUsuario = 'medico';
      }

      if (!usuario) {
        return res.status(401).json({ error: 'Credenciales inválidas' });
      }

      // Verificar contraseña
      const validPassword = await bcrypt.compare(contrasena, usuario.contraseña);
      if (!validPassword) {
        return res.status(401).json({ error: 'Credenciales inválidas' });
      }

      // Eliminar contraseña de la respuesta
      delete usuario.contraseña;

      // Generar token JWT
      const token = jwt.sign(
        { id: usuario.id, email: usuario.email, tipo: tipoUsuario },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN }
      );

      res.json({
        message: 'Login exitoso',
        token,
        user: { ...usuario, tipo: tipoUsuario }
      });
    } catch (error) {
      console.error('Error en login:', error);
      res.status(500).json({ error: 'Error al iniciar sesión' });
    }
  }
);

// Obtener perfil del usuario autenticado
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const tabla = req.user.tipo === 'medico' ? 'Medicos' : 'Pacientes';
    const result = await req.pool.query(
      `SELECT id, nombre_completo, email, telefono, 
              ${req.user.tipo === 'paciente' 
                ? 'direccion, fecha_nacimiento, genero, curp, contacto_emergencia_nombre, contacto_emergencia_telefono' 
                : 'especialidad, cedula_profesional, horario_atencion, numero_consultorio, fecha_registro, estatus'}
       FROM ${tabla} WHERE id = $1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    res.json({ ...result.rows[0], tipo: req.user.tipo });
  } catch (error) {
    console.error('Error obteniendo perfil:', error);
    res.status(500).json({ error: 'Error al obtener perfil' });
  }
});

// Actualizar perfil
router.put('/profile', authenticateToken,
  [
    body('nombre_completo').optional().notEmpty(),
    body('email').optional().isEmail(),
    body('telefono').optional().notEmpty(),
  ],
  async (req, res) => {
    const { 
      nombre_completo, email, telefono, direccion,
      contacto_emergencia_nombre, contacto_emergencia_telefono 
    } = req.body;
    
    const tabla = req.user.tipo === 'medico' ? 'Medicos' : 'Pacientes';

    try {
      let query, params;
      
      if (req.user.tipo === 'paciente') {
        query = `UPDATE ${tabla} 
                 SET nombre_completo = COALESCE($1, nombre_completo),
                     email = COALESCE($2, email),
                     telefono = COALESCE($3, telefono),
                     direccion = COALESCE($4, direccion),
                     contacto_emergencia_nombre = COALESCE($5, contacto_emergencia_nombre),
                     contacto_emergencia_telefono = COALESCE($6, contacto_emergencia_telefono)
                 WHERE id = $7
                 RETURNING id, nombre_completo, email, telefono, direccion, contacto_emergencia_nombre, contacto_emergencia_telefono`;
        params = [nombre_completo, email, telefono, direccion, contacto_emergencia_nombre, contacto_emergencia_telefono, req.user.id];
      } else {
        query = `UPDATE ${tabla} 
                 SET nombre_completo = COALESCE($1, nombre_completo),
                     email = COALESCE($2, email),
                     telefono = COALESCE($3, telefono)
                 WHERE id = $4
                 RETURNING id, nombre_completo, email, telefono`;
        params = [nombre_completo, email, telefono, req.user.id];
      }

      const result = await req.pool.query(query, params);

      res.json({
        message: 'Perfil actualizado exitosamente',
        user: result.rows[0]
      });
    } catch (error) {
      console.error('Error actualizando perfil:', error);
      res.status(500).json({ error: 'Error al actualizar perfil' });
    }
  }
);

// Recuperar contraseña
router.post('/recover-password',
  [body('email').isEmail().withMessage('Email inválido')],
  async (req, res) => {
    const { email } = req.body;

    try {
      // Buscar en pacientes
      let result = await req.pool.query(
        'SELECT id FROM Pacientes WHERE email = $1',
        [email]
      );

      // Si no encuentra, buscar en médicos
      if (result.rows.length === 0) {
        result = await req.pool.query(
          'SELECT id FROM Medicos WHERE email = $1',
          [email]
        );
      }

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Email no encontrado' });
      }

      res.json({ message: 'Se ha enviado un enlace de recuperación a tu email' });
    } catch (error) {
      console.error('Error en recuperación:', error);
      res.status(500).json({ error: 'Error al procesar la solicitud' });
    }
  }
);

module.exports = router;
module.exports.authenticateToken = authenticateToken;

// ─── Buscar paciente por ID (solo médicos) ───────────────────────────────────
router.get('/pacientes/:id', authenticateToken, async (req, res) => {
  if (req.user.tipo !== 'medico') {
    return res.status(403).json({ error: 'Acceso restringido a médicos' });
  }

  const { id } = req.params;
  if (isNaN(id) || Number(id) < 1) {
    return res.status(400).json({ error: 'ID inválido' });
  }

  try {
    const result = await req.pool.query(
      `SELECT id, nombre_completo, email, telefono, direccion,
              fecha_nacimiento, genero, curp,
              contacto_emergencia_nombre, contacto_emergencia_telefono,
              fecha_registro, estatus
       FROM Pacientes
       WHERE id = $1 AND estatus = 'activo'`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Paciente no encontrado' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error buscando paciente:', error);
    res.status(500).json({ error: 'Error al buscar paciente' });
  }
});
