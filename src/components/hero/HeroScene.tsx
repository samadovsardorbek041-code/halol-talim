import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Float } from '@react-three/drei'
import * as THREE from 'three'

// ---------------------------------------------------------------------------
// 3D raqamli qalqon: navy metall qalqon, oltin hoshiya, zumrad belgi,
// oldida ochiq kitob va atrofida ko‘tarilayotgan ma’lumotlar oqimi.
// ---------------------------------------------------------------------------

function shieldShape(scale = 1) {
  const s = new THREE.Shape()
  const p = (x: number, y: number) => [x * scale, y * scale] as const
  s.moveTo(...p(0, 1.28))
  s.bezierCurveTo(...p(0.42, 1.06), ...p(0.78, 1.0), ...p(1.06, 1.04))
  s.lineTo(...p(1.06, 0.22))
  s.bezierCurveTo(...p(1.06, -0.56), ...p(0.56, -1.08), ...p(0, -1.38))
  s.bezierCurveTo(...p(-0.56, -1.08), ...p(-1.06, -0.56), ...p(-1.06, 0.22))
  s.lineTo(...p(-1.06, 1.04))
  s.bezierCurveTo(...p(-0.78, 1.0), ...p(-0.42, 1.06), ...p(0, 1.28))
  return s
}

function Shield() {
  const body = useMemo(() => new THREE.ExtrudeGeometry(shieldShape(), { depth: 0.22, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 8, curveSegments: 48 }), [])
  const rim = useMemo(() => {
    const outer = shieldShape(1.0)
    outer.holes.push(new THREE.Path(shieldShape(0.88).getPoints(96)))
    return new THREE.ExtrudeGeometry(outer, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 4, curveSegments: 48 })
  }, [])
  const check = useMemo(() => {
    const c = new THREE.Shape()
    c.moveTo(-0.42, 0.02); c.lineTo(-0.14, -0.28); c.lineTo(0.46, 0.36); c.lineTo(0.34, 0.47); c.lineTo(-0.14, -0.05); c.lineTo(-0.3, -0.1); c.closePath()
    return new THREE.ExtrudeGeometry(c, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 3 })
  }, [])

  return (
    <group>
      <mesh geometry={body} position={[0, 0, -0.11]}>
        <meshPhysicalMaterial color="#0B1D36" metalness={0.55} roughness={0.28} clearcoat={1} clearcoatRoughness={0.15} />
      </mesh>
      <mesh geometry={rim} position={[0, 0, 0.2]}>
        <meshStandardMaterial color="#E2C462" metalness={0.75} roughness={0.32} emissive="#6B5212" emissiveIntensity={0.45} />
      </mesh>
      <mesh geometry={check} position={[0, 0.06, 0.24]}>
        <meshStandardMaterial color="#10B981" emissive="#10B981" emissiveIntensity={0.55} metalness={0.3} roughness={0.35} />
      </mesh>
    </group>
  )
}

function Book() {
  const page = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.62, 0.8, 16, 1)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      pos.setZ(i, Math.sin(((x + 0.31) / 0.62) * Math.PI) * 0.06) // sahifa egilishi
    }
    g.computeVertexNormals()
    return g
  }, [])
  const lines = useMemo(() => Array.from({ length: 5 }, (_, i) => -0.22 + i * 0.11), [])
  return (
    <group rotation={[-0.55, 0, 0]}>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.31, 0, 0]} rotation={[0, side * -0.28, 0]}>
          <mesh geometry={page}>
            <meshStandardMaterial color="#F4F7FB" roughness={0.75} side={THREE.DoubleSide} />
          </mesh>
          {lines.map((y) => (
            <mesh key={y} position={[0, y, 0.07]}>
              <planeGeometry args={[0.42, 0.018]} />
              <meshBasicMaterial color={side < 0 ? '#2563EB' : '#10B981'} transparent opacity={0.55} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 0, -0.02]}>
        <boxGeometry args={[1.34, 0.86, 0.04]} />
        <meshStandardMaterial color="#102746" metalness={0.4} roughness={0.4} />
      </mesh>
    </group>
  )
}

/** Atrofda ko‘tarilayotgan ma’lumot bloklari (instanced) */
function DataStream({ count = 70 }: { count?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const seeds = useMemo(
    () => Array.from({ length: count }, (_, i) => ({ angle: (i / count) * Math.PI * 2 + Math.random() * 0.3, radius: 1.7 + Math.random() * 0.9, y: Math.random() * 4 - 2, speed: 0.25 + Math.random() * 0.45, size: 0.025 + Math.random() * 0.04 })),
    [count],
  )
  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const c1 = new THREE.Color('#2563EB')
    const c2 = new THREE.Color('#10B981')
    const c3 = new THREE.Color('#D4AF37')
    seeds.forEach((_, i) => mesh.setColorAt(i, i % 9 === 0 ? c3 : i % 2 ? c1 : c2))
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [seeds])
  useFrame((_, delta) => {
    const mesh = ref.current
    if (!mesh) return
    seeds.forEach((s, i) => {
      s.y += s.speed * delta
      if (s.y > 2.2) s.y = -2.2
      s.angle += delta * 0.08
      dummy.position.set(Math.cos(s.angle) * s.radius, s.y, Math.sin(s.angle) * s.radius * 0.45 - 0.4)
      const fade = 1 - Math.abs(s.y) / 2.2
      dummy.scale.setScalar(s.size * (0.4 + fade))
      dummy.rotation.set(s.y, s.angle, 0)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial emissiveIntensity={0.6} toneMapped={false} />
    </instancedMesh>
  )
}

function Rig({ children }: { children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null)
  const blue = useRef<THREE.PointLight>(null)
  const green = useRef<THREE.PointLight>(null)
  useFrame((state, delta) => {
    const g = group.current
    if (g) {
      g.rotation.y = THREE.MathUtils.damp(g.rotation.y, state.pointer.x * 0.45, 3, delta)
      g.rotation.x = THREE.MathUtils.damp(g.rotation.x, -state.pointer.y * 0.22, 3, delta)
    }
    const t = state.clock.elapsedTime
    if (blue.current) blue.current.position.set(Math.cos(t * 0.5) * 3, 1.2 + Math.sin(t * 0.7) * 0.6, 2.4)
    if (green.current) green.current.position.set(Math.sin(t * 0.4) * -3, -1.2, 2)
  })
  return (
    <>
      <pointLight ref={blue} color="#3B78F2" intensity={2.4} decay={0} />
      <pointLight ref={green} color="#10B981" intensity={1.4} decay={0} />
      <group ref={group}>{children}</group>
    </>
  )
}

export default function HeroScene({ label }: { label: string }) {
  const wrap = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(true)
  useEffect(() => {
    if (!wrap.current) return
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { threshold: 0.05 })
    io.observe(wrap.current)
    const onVis = () => setActive(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', onVis)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  return (
    <div ref={wrap} className="absolute inset-0" role="img" aria-label={label}>
      <Canvas frameloop={active ? 'always' : 'never'} dpr={[1, 1.75]} camera={{ position: [0, -0.1, 6.3], fov: 36 }} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}>
        <ambientLight intensity={0.55} />
        <directionalLight position={[3, 4, 5]} intensity={1.6} />
        <directionalLight position={[-4, -2, -3]} intensity={0.5} color="#D4AF37" />
        <Rig>
          <Float speed={1.4} rotationIntensity={0.25} floatIntensity={0.6}>
            <group position={[0, 0.42, 0]} scale={1.05}>
              <Shield />
            </group>
          </Float>
          <Float speed={1.8} rotationIntensity={0.2} floatIntensity={0.8}>
            <group position={[0.15, -1.32, 0.9]} scale={0.9}>
              <Book />
            </group>
          </Float>
          <DataStream />
        </Rig>
      </Canvas>
    </div>
  )
}
