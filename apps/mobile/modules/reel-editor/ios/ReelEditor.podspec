Pod::Spec.new do |s|
  s.name           = 'ReelEditor'
  s.version        = '1.0.0'
  s.summary        = 'Joins clips, text and music into one video for YKC reels'
  s.author         = 'Your Kindness Corner'
  s.homepage       = 'https://yourkindnesscorner.com'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
