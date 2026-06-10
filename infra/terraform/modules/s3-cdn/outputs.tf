output "distribution_id"       { value = aws_cloudfront_distribution.this.id }
output "distribution_domain"   { value = aws_cloudfront_distribution.this.domain_name }
output "web_bucket"            { value = aws_s3_bucket.web.id }
output "web_bucket_arn"        { value = aws_s3_bucket.web.arn }
output "images_bucket"         { value = aws_s3_bucket.images.id }
output "images_bucket_arn"     { value = aws_s3_bucket.images.arn }
