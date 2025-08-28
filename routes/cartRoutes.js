// routes/cartRoutes.js
const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const { productos } = require('../data.js');

const router = express.Router();
const carritos = new Map();


const getUserCart = (userId) => {//carro de usuario
  if (!carritos.has(userId)) carritos.set(userId, []);
  return carritos.get(userId);
};

const findProduct = (id) => productos.find(p => p.id == id);//buscar el produc

const calcTotals = (cart) => {//crear un array con los resultados
  const subtotal = cart.reduce((acc, it) => acc + it.subtotal, 0);
  const items = cart.reduce((acc, it) => acc + it.cantidad, 0);
  return { items, subtotal };//res de calculos
};

/** Obtener carrito del usuario */
router.get('/carrito', authMiddleware, (req, res) => {
  const cart = getUserCart(req.user.id);
  res.json({ cart, ...calcTotals(cart) });
});

// Agregar producto al carrito
router.post('/carrito/add', authMiddleware, (req, res) => {
  const { id, cantidad } = req.body;
  const userId = req.user.id;

  if (!id || !Number.isInteger(cantidad) || cantidad <= 0) {
    return res.status(400).json({ error: 'Datos inválidos' });
  }

  const producto = findProduct(id);
  if (!producto) return res.status(404).json({ error: 'Producto no encontrado' });

  if (producto.stock < cantidad) {
    return res.status(400).json({ error: `Stock insuficiente. Disponible: ${producto.stock}` });
  }

  //descontar stock
  producto.stock -= cantidad;

  const cart = getUserCart(userId);
  const posProd = cart.findIndex(it => it.id == id);

  if (posProd >= 0) {
    cart[posProd].cantidad += cantidad;
    cart[posProd].subtotal = cart[posProd].cantidad * cart[posProd].precio;
  } else {
    cart.push({
      id: producto.id,
      nombre: producto.nombre,
      equipo: producto.equipo,
      cantidad,
      precio: producto.precio,
      img: producto.img,
      subtotal: producto.precio * cantidad
    });
  }

  res.json({ message: 'Producto agregado', cart, ...calcTotals(cart) });
});

//actualizar la cantidad
router.put('/carrito/update/:productId', authMiddleware, (req, res) => {
  const { productId } = req.params;
  const { cantidad } = req.body;
  const userId = req.user.id;

  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    return res.status(400).json({ error: 'Datos inválidos' });
  }

  const cart = getUserCart(userId);

  const posProd = cart.findIndex(it => it.id == productId);
  if (posProd < 0){ 
    return res.status(404).json({ error: 'Item no está en el carrito' });
  } 

  const producto = findProduct(productId);
  if (!producto) {
    return res.status(404).json({ error: 'Producto no existe en el catálogo' });
  } 

  const actual = cart[posProd].cantidad;
  const resto = cantidad - actual;

  if (resto > 0) {
    if (producto.stock < resto) {
      return res.status(400).json({ error: `Stock insuficiente para aumentar. Disponible: ${producto.stock}` });
    }
    producto.stock -= resto;
  } else if (resto < 0) {
    producto.stock += Math.abs(resto);
  }

  cart[posProd].cantidad = cantidad;
  cart[posProd].subtotal = cantidad * cart[posProd].precio;

  res.json({ message: 'Cantidad actualizada', cart, ...calcTotals(cart) });
});

//--- Eliminar producto del carrito
router.delete('/carrito/remove/:productId', authMiddleware, (req, res) => {
  const { productId } = req.params;
  const userId = req.user.id;

  const cart = getUserCart(userId);
  const posProd = cart.findIndex(it => it.id == productId);

  if (posProd < 0) {
    return res.status(404).json({ error: 'Item no está en el carrito' });
  }

  const item = cart[posProd];
  const producto = findProduct(productId);
  if(producto) {
    producto.stock += item.cantidad;
  }
  
  cart.splice(posProd, 1);
  
  res.json({ message: 'Producto eliminado', cart, ...calcTotals(cart) });
});

//Vaciar carrito
router.delete('/carrito/clear', authMiddleware, (req, res) => {
  const userId = req.user.id;
  const cart = getUserCart(userId);

  for (const it of cart) {
    const producto = findProduct(it.id);
    if (producto) producto.stock += it.cantidad;
  }

  carritos.set(userId, []);

  res.json({ message: 'Carrito vaciado', cart: [], items: 0, subtotal: 0 });
});

//Pagarr
router.post('/pago', authMiddleware, (req, res) => {
  const { cantidadPagada } = req.body;
  const userId = req.user.id;
  const cart = getUserCart(userId);
  const { subtotal } = calcTotals(cart);

  if (subtotal <= 0) return res.status(400).json({ error: 'Carrito vacío' });
  const pago = Number(cantidadPagada);

  if (!Number.isFinite(pago) || pago < subtotal) {
    return res.status(400).json({ error: `Debe pagar al menos $${subtotal}` });
  }

  // En este punto, el stock ya estaba reservado. Confirmamos compra y limpiamos carrito.
  carritos.set(userId, []);
  res.json({ message: `Pago exitoso de $${pago}. ¡Gracias por su compra!` });
});

module.exports = router;