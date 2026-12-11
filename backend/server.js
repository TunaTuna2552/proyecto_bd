require("dotenv").config();
const express = require("express");
const cors = require("cors");
const conexion = require("./db"); // Importamos la conexión creada en db.js
const Resena = require("./mongo"); //Modelo MongoDb creado en mongo.js
const { subirImagenCloudinary } = require("./cloudinary"); //Servico de imágenes en Cloudinary

const app = express();

// Middlewares globales
app.use(cors()); // Permitir peticiones desde el frontend
//Aplicamos el ,imite a 10MB para el envio de imágenes en Base64 hacia cloudinary
app.use(express.json({ limit: "10mb" })); // Habilitar la lectura de datos en formato JSON en el cuerpo (req.body)

async function inicializarBaseDatos() {
  await conexion.promise().query(`
    CREATE TABLE IF NOT EXISTS productos (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nombre VARCHAR(255) NOT NULL,
      precio DECIMAL(14,2) NOT NULL,
      stock INT NOT NULL,
      imagen_url VARCHAR(500) DEFAULT NULL
    )
  `);

  await conexion.promise().query(`
    CREATE TABLE IF NOT EXISTS formulario (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nombre VARCHAR(255) NOT NULL,
      asunto VARCHAR(255) NOT NULL,
      correo VARCHAR(255) NOT NULL,
      mensaje TEXT NOT NULL
    )
  `);

  console.log("Tablas MySQL verificadas");
}

// Ruta de prueba
app.get("/", (req, res) => {
  res.send("Servidor funcionando correctamente");
});

// 1. Obtener todos los productos (READ)
app.get("/productos", (req, res) => {
  const sql = "SELECT * FROM productos";

  conexion.query(sql, (error, resultados) => {
    if (error) {
      console.error("Error al consultar:", error);
      return res.status(500).json({ mensaje: "Error al consultar los productos" });
    }
    // Retornamos el array de productos como JSON al cliente
    res.json(resultados);
  });
});

// 2. Crear un nuevo producto (CREATE)
app.post("/productos", async (req, res) => {
  try {
    const { nombre, precio, stock, imagenBase64, imagen_url } = req.body;
    let urlImagenFinal = imagen_url || null;

    //Si el usuario seleccionó un archivo de imagen, la subimos a cloudinary
    if (imagenBase64) {
      urlImagenFinal = await subirImagenCloudinary(imagenBase64);
    }

    // Consulta parametrizada con '?' para prevenir inyección SQL
    const sql = "INSERT INTO productos (nombre, precio, stock, imagen_url) VALUES (?, ?, ?, ?)";
    const valores = [nombre, precio, stock, urlImagenFinal];

    conexion.query(sql, valores, (error, resultado) => {
      if (error) {
        console.error("Error al insertar:", error);
        return res.status(500).json({
          mensaje: "Error al crear el producto: " + (error.sqlMessage || error.message),
        });
      }

      res.status(201).json({
        mensaje: "Producto creado correctamente",
        id: resultado.insertId,
        imagen_url: urlImagenFinal,
      });
    });

  } catch (error) {
    console.error("Error al subir imagen o crear producto", error.message || error);
    res.status(500).json({
      mensaje: error.message || error?.error?.message || "Error al subir la imagen a Cloudinary",
    });
  }
});

// 3. Actualizar un producto existente (UPDATE)
app.put("/productos/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const { nombre, precio, stock, imagenBase64, imagen_url } = req.body;
    let urlImagenFinal = imagen_url || null;

    //Si el usuarioa escogió una nueva imagen al editar, la subimos a Cloudinary y reemplazamos el enlace
    if (imagenBase64) {
      urlImagenFinal = await subirImagenCloudinary(imagenBase64)
    }

    const sql = "UPDATE productos SET nombre = ?, precio = ?, stock = ?, imagen_url = COALESCE(?, imagen_url) WHERE id = ?";
    const valores = [nombre, precio, stock, urlImagenFinal, id];

    conexion.query(sql, valores, (error, resultado) => {
      if (error) {
        console.error("Error al actualizar:", error);
        return res.status(500).json({ mensaje: "Error al actualizar el producto" });
      }
      res.json({
        mensaje: "Producto actualizado correctamente",
        imagen_url: urlImagenFinal,
      });
    });
  } catch (error) {
    console.error("Error al actualizar el producto o imagen", error.message);
    res.status(500).json({
      mensaje: error.message || "Error al actualizar la imagen en cloudinary"
    });
  }
});

// 4. Eliminar un producto (DELETE)
app.delete("/productos/:id", (req, res) => {
  const id = req.params.id;
  const sql = "DELETE FROM productos WHERE id = ?";

  conexion.query(sql, [id], (error, resultado) => {
    if (error) {
      console.error("Error al eliminar:", error);
      return res.status(500).json({ mensaje: "Error al eliminar el producto" });
    }
    res.json({ mensaje: "Producto eliminado correctamente" });
  });
});

// 5. Guardar un mensaje de contacto (CREATE en formulario)
app.post("/contacto", (req, res) => {
  const { nombre, asunto, correo, email, mensaje } = req.body;
  const correoFinal = (correo || email || "").trim();

  if (!nombre || !asunto || !correoFinal || !mensaje) {
    return res.status(400).json({ mensaje: "Todos los campos son obligatorios" });
  }

  const sql = "INSERT INTO formulario (nombre, asunto, correo, mensaje) VALUES (?, ?, ?, ?)";
  const valores = [nombre, asunto, correoFinal, mensaje];

  conexion.query(sql, valores, (error, resultado) => {
    if (error) {
      console.error("Error al guardar mensaje de contacto:", error);
      return res.status(500).json({ mensaje: "Error al guardar el mensaje en la base de datos" });
    }

    res.status(201).json({
      mensaje: "Mensaje de contacto guardado correctamente",
      id: resultado.insertId,
    });
  });
});

// 6. Obtener mensajes de contacto (READ de formulario)
app.get("/contacto", (req, res) => {
  const sql = "SELECT * FROM formulario ORDER BY id DESC";

  conexion.query(sql, (error, resultados) => {
    if (error) {
      console.error("Error al consultar mensajes:", error);
      return res.status(500).json({ mensaje: "Error al consultar los mensajes" });
    }
    res.json(resultados);
  });
});

// 7. Eliminar un mensaje de contacto por ID (DELETE de formulario)
app.delete("/contacto/:id", (req, res) => {
  const id = req.params.id;
  const sql = "DELETE FROM formulario WHERE id = ?";

  conexion.query(sql, [id], (error, resultado) => {
    if (error) {
      console.error("Error al eliminar mensaje:", error);
      return res.status(500).json({ mensaje: "Error al eliminar el mensaje" });
    }
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ mensaje: "Mensaje no encontrado" });
    }
    res.json({ mensaje: "Mensaje eliminado correctamente" });
  });
});

// 8. Eliminar todos los mensajes de contacto (DELETE ALL de formulario)
app.delete("/contacto", (req, res) => {
  const sql = "DELETE FROM formulario";

  conexion.query(sql, (error, resultado) => {
    if (error) {
      console.error("Error al eliminar todos los mensajes:", error);
      return res.status(500).json({ mensaje: "Error al vaciar los mensajes" });
    }
    res.json({ mensaje: "Todos los mensajes han sido eliminados correctamente" });
  });
});

//=================================================
//RUTAS DE RESEÑAS DE PRODUCTOS (MONGODB = NOSQL)
//=================================================

//8. Obtener todas las reseñas (READ)

app.get("/resenas", async(req, res) => {
  try {
    const resenas = await Resena.find().sort({fecha: -1});
    res.json(resenas);
  } catch (error) {
      console.error("Error al consultar las resenas", error);
      res.status(500).json({mensaje: "Erros al consultar las resenas"});
  }
})


//9. Crear una nueva reseña (CREATE)
app.post("/resenas", async(req, res) => {
  try {
    const {producto, cliente, calificacion, comentario, etiquetas, detalles} = req.body;
    if (!producto || !cliente || !calificacion || !comentario) {
      return res
      .status(400)
      .json({mensaje:"Producto, clinete, calificacion y comentario son obligatorios"});
    }
    const nuevaResena = new Resena({
      producto,
      cliente,
      calificacion: Number(calificacion),
      comentario,
      etiquetas: Array.isArray(etiquetas) ? etiquetas : [],
      detalles: {
        pros: detalles?.pros || "",
        contras: detalles?.contras || "",
      },
    });
    const resenaGuardada = await nuevaResena.save();
    res.status(201).json({
      mensaje: "Reseña registrada correctamente",
      id: resenaGuardada._id,
      documento: resenaGuardada,
    });
  } catch (error) {
    console.error("Error al crear reseña", error);
    res.status(500).json({mensaje: "Error al guardar la reseña"});
  }
});

//10. Actuaaliza una reseña existente por su _id (UPDATE)
app.put("/resenas/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const {producto, cliente, calificacion, comentario, etiquetas, detalles} = req.body;

    if (!producto || !cliente || !calificacion || !comentario) {
      return res
        .status(400)
        .json({mensaje: "Producto, cliente, calificación y comentario son obligatorios"});
    }

    const resenaActualizada = await Resena.findByIdAndUpdate(
      id, 
      {
        producto, 
        cliente, 
        calificacion: Number(calificacion),
        comentario,
        etiquetas: Array.isArray(etiquetas) ? etiquetas:[],
        detalles: {
          pros: detalles?.pros ||  "",
          contras: detalles?.contras || "",
        },
      },
      {returnDocument: "after", runValidators: true}
    );
    if ( !resenaActualizada) {
      return res.status(404).json({mensaje: "Reseña no encontrada"});
    }

    res.json({
      mensaje: "Reseña actualizada correctamente", 
      documento: resenaActualizada,
    });
  } catch (error) {
    console.error("Error al actualizar reseña", error);
    res.status(500).json({mensaje: "Error al actualizar la reseña"});
  }
});


//11. Eliminar una reseña tambien por su _id(DELETE)
app.delete("/resenas/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const resenaEliminada = await Resena.findByIdAndDelete(id);

    if (!resenaEliminada) {
      return res.status(404).json({mensaje: "Reseña no encontrada"});
    }
    res.json({mensaje: "Reseña eliminada correctamente"});
  } catch (error) {
    res.status(500).json({mensaje: "Error al eliminar la reseña"});
    console.error("Error al eliminar la reseña", error);
  }
});


// Iniciar servidor en el puerto 3000
const PORT = process.env.PORT || 3000;
inicializarBaseDatos()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Servidor ejecutándose en http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("No se pudo inicializar MySQL:", error.message);
    process.exit(1);
  });