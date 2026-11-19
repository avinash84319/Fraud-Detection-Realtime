import React from 'react'
import {
  ShoppingCart,
  Package,
  ShoppingBag,
  Building,
  Plane,
  Pill,
  Utensils,
  Fuel,
  Laptop,
  Shirt,
  RefreshCw,
  Smartphone,
  Dices,
  DollarSign,
  Gem,
  CreditCard,
  Car,
  Store,
  Film
} from 'lucide-react'

export function getCategoryLucide(category = '', merchant = '') {
  const m = (merchant || '').toLowerCase()
  const c = (category || '').toLowerCase()

  if (m.includes('casino') || m.includes('bet') || c.includes('gambling')) return Dices
  if (m.includes('crypto') || m.includes('fx') || m.includes('trading') || c.includes('financial')) return DollarSign
  if (m.includes('flight') || m.includes('airline') || m.includes('delta') || c.includes('travel')) return Plane
  if (m.includes('hotel') || m.includes('marriott') || c.includes('hotel')) return Building
  if (m.includes('gas') || m.includes('shell') || c.includes('gas')) return Fuel
  if (m.includes('uber') || m.includes('taxi') || m.includes('cab')) return Car
  if (m.includes('spotify') || m.includes('netflix') || c.includes('entertainment')) return Film
  if (m.includes('zara') || c.includes('clothing')) return Shirt
  if (m.includes('best buy') || m.includes('apple') || c.includes('electronics')) return Laptop
  if (m.includes('amazon') || c.includes('online_retail')) return Package
  if (c.includes('grocery')) return ShoppingCart
  if (c.includes('retail')) return ShoppingBag
  if (c.includes('pharmacy')) return Pill
  if (c.includes('food')) return Utensils
  if (c.includes('subscription')) return RefreshCw
  if (c.includes('digital')) return Smartphone
  if (c.includes('luxury')) return Gem

  return CreditCard
}

export default function CategoryIcon({ category, merchant, className = 'w-4 h-4' }) {
  const IconComponent = getCategoryLucide(category, merchant)
  return <IconComponent className={className} />
}
