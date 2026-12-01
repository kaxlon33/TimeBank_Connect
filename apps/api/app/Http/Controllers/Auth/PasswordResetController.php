<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PasswordResetController extends Controller
{
    /**
     * Always answers the same way, so nobody can use this form to find out
     * which emails have an account.
     */
    public function sendLink(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'string', 'email']]);

        Password::sendResetLink(['email' => Str::lower($data['email'])]);

        return response()->json(['email' => $data['email']]);
    }

    /**
     * Local sample only: the member types a new password and it is saved straight away.
     * No email is sent. Refused outside the local environment.
     */
    public function setNewPassword(Request $request): JsonResponse
    {
        abort_unless(in_array(app()->environment(), ['local', 'testing'], true), 404);

        $data = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string', \Illuminate\Validation\Rules\Password::min(8)],
        ]);

        $user = \App\Models\User::where('email', Str::lower($data['email']))->first();
        if ($user) {
            $user->forceFill(['password' => Hash::make($data['password']), 'remember_token' => Str::random(60)])->save();
        }

        return response()->json(['message' => 'If an account exists for that email, its password has been changed.']);
    }

    public function reset(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string', \Illuminate\Validation\Rules\Password::min(8)],
        ]);

        $status = Password::reset(
            ['email' => Str::lower($data['email']), 'password' => $data['password'], 'token' => $data['token']],
            function ($user, string $password) {
                $user->forceFill(['password' => Hash::make($password), 'remember_token' => Str::random(60)])->save();
                event(new PasswordReset($user));
            },
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages(['email' => 'This reset link has expired. Ask for a new one.']);
        }

        return response()->json(['message' => 'Password updated']);
    }
}
