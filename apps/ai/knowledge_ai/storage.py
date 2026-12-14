from .models import DataSource, TenantIdentity, TenantSnapshot


class TenantStore:
    """A signed request's snapshot. Never cached, persisted or looked up by slug."""

    def __init__(self, tenant: TenantIdentity, snapshot: TenantSnapshot):
        self._id = tenant.id
        self._snapshot = snapshot

    def snapshot(self, tenant: TenantIdentity) -> TenantSnapshot:
        if tenant.id != self._id:
            raise ValueError("Tenant mismatch")
        return self._snapshot

    def search(self, tenant: TenantIdentity, query: str, limit: int = 5) -> list[DataSource]:
        needle = query.lower().strip()
        sources = self.snapshot(tenant).sources
        if not needle:
            return sources[:limit]
        scored: list[tuple[int, DataSource]] = []
        for source in sources:
            haystack = f"{source.name}\n{source.kind}\n{source.content}".lower()
            score = haystack.count(needle)
            for token in needle.split():
                score += haystack.count(token)
            if score > 0:
                scored.append((score, source))
        scored.sort(key=lambda item: item[0], reverse=True)
        return [source for _, source in scored[:limit]]
