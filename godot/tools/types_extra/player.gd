## The gun in the hands. core/guns.blood `Player.gun`.
func gun() -> SlamGun:
	return SlamGuns.gun(main if slot == 0 else second)

func gun_id() -> int:
	return main if slot == 0 else second

func ammo() -> int:
	return ammo_a if slot == 0 else ammo_b

func set_ammo(n: int) -> void:
	if slot == 0:
		ammo_a = n
	else:
		ammo_b = n

## Where the eyes are: one sees from there, and every bullet starts there.
func eye() -> Vector3:
	return Vector3(x, y + height - SlamK.EYE, z)

## The way the eyes look, without the kick of the gun.
func looks() -> Vector3:
	var c := cos(pitch)
	return Vector3(-sin(yaw) * c, sin(pitch), -cos(yaw) * c)
