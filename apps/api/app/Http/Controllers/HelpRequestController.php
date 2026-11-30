<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreHelpRequestRequest;
use App\Http\Resources\HelpRequestResource;
use App\Models\HelpRequest;
use App\Services\HelpRequestService;
use App\Services\UserStatsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class HelpRequestController extends Controller
{
    public function __construct(
        private readonly HelpRequestService $service,
        private readonly UserStatsService $stats,
    ) {}

    /** Requests the member received (as helper) or sent (as requester), newest first. */
    public function index(Request $request)
    {
        $data = $request->validate(['box' => ['nullable', 'in:received,sent']]);
        $column = ($data['box'] ?? 'received') === 'sent' ? 'requester_id' : 'provider_id';

        $hiddenColumn = $column === 'requester_id' ? 'hidden_by_requester_at' : 'hidden_by_provider_at';

        $requests = HelpRequest::query()
            ->where($column, $request->user()->id)
            ->whereNull($hiddenColumn)
            // When the requester cancels, the helper's list drops it. A helper's own cancellation stays visible.
            ->when($column === 'provider_id', fn ($q) => $q->whereNot(fn ($w) => $w
                ->where('status', \App\Enums\RequestStatus::Cancelled->value)
                ->whereColumn('cancelled_by', 'requester_id')))
            ->latest('created_at')->latest('id')
            ->limit(100)
            ->get();

        return $this->present($requests);
    }

    /**
     * Removes a cancelled request from the signed-in person's own list only.
     * The other person keeps it, and no credits are touched.
     */
    public function hide(Request $request, int $id): JsonResponse
    {
        $help = HelpRequest::query()->involving($request->user()->id)->findOrFail($id);
        abort_unless($help->status === \App\Enums\RequestStatus::Cancelled, 409, 'Only a cancelled request can be removed from your list.');

        $asRequester = $help->requester_id === $request->user()->id;
        $help->forceFill([$asRequester ? 'hidden_by_requester_at' : 'hidden_by_provider_at' => now()])->save();

        return response()->json(['message' => 'Removed from your list']);
    }

    public function store(StoreHelpRequestRequest $request): JsonResponse
    {
        $created = $this->service->create($request->user(), $request->validated());

        return $this->one($created->id, 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        // Someone else's request looks the same as one that does not exist.
        HelpRequest::query()->involving($request->user()->id)->findOrFail($id);

        return $this->one($id);
    }

    public function accept(Request $request, int $id): JsonResponse
    {
        $this->service->accept($id, $request->user());

        return $this->one($id);
    }

    public function decline(Request $request, int $id): JsonResponse
    {
        $this->service->decline($id, $request->user());

        return $this->one($id);
    }

    public function markDone(Request $request, int $id): JsonResponse
    {
        $this->service->markDone($id, $request->user());

        return $this->one($id);
    }

    public function cancel(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['reason' => ['nullable', 'string', 'max:500']]);
        $this->service->cancel($id, $request->user(), $data['reason'] ?? null);

        return $this->one($id);
    }

    /** The requester confirms the session: this is the call that moves credits. */
    public function complete(Request $request, int $id): JsonResponse
    {
        $this->service->complete($id, $request->user());

        return $this->one($id);
    }

    // ---- helpers ----------------------------------------------------------

    private function one(int $id, int $status = 200): JsonResponse
    {
        $request = HelpRequest::query()->findOrFail($id);
        $request->load(['skill:id,title,image_path,category_id', 'skill.category:id,slug', 'requester.area.country', 'provider.area.country', 'reviews']);
        $this->stats->attach([$request->requester, $request->provider]);

        return (new HelpRequestResource($request))->response()->setStatusCode($status);
    }

    /** Load what the resource needs in a few queries and hand back resources. */
    private function present($requests)
    {
        $requests->load(['skill:id,title,image_path,category_id', 'skill.category:id,slug', 'requester.area.country', 'provider.area.country', 'reviews']);
        $this->stats->attach($requests->flatMap(fn ($r) => [$r->requester, $r->provider]));

        return HelpRequestResource::collection($requests);
    }
}
