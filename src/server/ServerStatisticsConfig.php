<?php

declare(strict_types=1);

/** Uses the manifest of the served release as the activation boundary for the disclosed processing. */
final class ServerStatisticsConfig
{
    /** Fail closed until the deployed manifest explicitly enables the disclosed statistics. */
    public static function enabled(?string $manifest = null): bool
    {
        $manifest ??= dirname(__DIR__) . '/package.json';
        $source = is_file($manifest) ? @file_get_contents($manifest) : false;
        $data = is_string($source) ? json_decode($source, true) : null;
        return is_array($data) && ($data['serverStatisticsEnabled'] ?? false) === true;
    }

    /** Keep one ledger at the document root: each release has its own directory and is removed later. */
    public static function dataDirectory(?string $appRoot = null): string
    {
        $appRoot ??= dirname(__DIR__);
        $parent = dirname($appRoot);
        return (basename($parent) === 'releases' ? dirname($parent) : $appRoot) . '/.usage-data';
    }
}
