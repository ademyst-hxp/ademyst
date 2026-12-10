export default defineNuxtRouteMiddleware(() => {
	const { session } = useAuthSession();

	if (!session.value) {
		return navigateTo("/auth/login");
	}

	if ((session.value.profile.level ?? 0) < 6) {
		throw createError({
			statusCode: 403,
			statusMessage: "Insufficient permissions",
		});
	}
});
