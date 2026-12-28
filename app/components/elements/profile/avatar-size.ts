export type AvatarSize = "sm" | "md" | "lg" | "xl" | number;

/**
 * Résout une taille d'avatar (token ou nombre) en pixels.
 * Partagé entre Avatar (rendu) et AvatarStack (calcul des découpes).
 */
export function useAvatarSize() {
	const spacing = useState<number>("spacing", () => 3);

	function resolveAvatarSize(size: AvatarSize | "xs" = "md"): number {
		if (typeof size === "number") {
			return size;
		}

		const sizes = {
			xs: 6 * spacing.value,
			sm: 8 * spacing.value,
			md: 12 * spacing.value,
			lg: 16 * spacing.value,
			xl: 24 * spacing.value,
		} as const;

		return sizes[size];
	}

	return { resolveAvatarSize };
}
